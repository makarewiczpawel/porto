"""Porto uczy samych słów — zwroty i lekcje są na innej platformie.

Trzy rzeczy są tu ważniejsze od samego filtra: nic nie jest kasowane (postęp
w zwrotach zostaje w bazie), każdy licznik mówi to samo co sesja, a talia
złożona z samych zwrotów znika z listy, zamiast wisieć pusta.
"""

from datetime import datetime, timedelta, timezone

import pytest

from app.models import Deck, DeckItem, Item, User, UserItemState
from app.services import task_builder as tb


@pytest.fixture
def user(db, registered) -> User:
    return db.get(User, registered["user"]["id"])


def _deck(db, entries: list[tuple[str, str]], name="Słowa i zwroty", position=1) -> list[Item]:
    deck = Deck(slug=name.lower().replace(" ", "-"), name=name, position=position, is_shared=True)
    db.add(deck)
    db.flush()
    items = []
    for index, (pt, kind) in enumerate(entries):
        item = Item(pt=pt, pl=f"pl {pt}", type=kind, cefr_level="A1", source="seed", verified=True)
        db.add(item)
        db.flush()
        db.add(DeckItem(deck_id=deck.id, item_id=item.id, position=index))
        items.append(item)
    db.commit()
    return items


ENTRIES = [
    ("quanto custa?", "phrase"),
    ("casa", "word"),
    ("Não tenho tempo.", "sentence"),
    ("casa de banho", "word"),  # jednostka słownika, nie zwrot
    ("por favor", "phrase"),
    ("livro", "word"),
    ("mesa", "word"),
    ("cadeira", "word"),
]
WORDS = ["casa", "casa de banho", "livro", "mesa", "cadeira"]


def _review_all(db, user, items):
    # Poniżej progu odblokowania drugiego kierunku, żeby liczby sprawdzały sam
    # filtr, a nie dokładanie kart PL→PT.
    past = datetime.now(timezone.utc) - timedelta(days=1)
    for item in items:
        db.add(UserItemState(user_id=user.id, item_id=item.id, direction="recognition",
                             state="review", due=past, stability=5.0, difficulty=5.0,
                             reps=1, correct_reps=1))
    db.commit()


def test_new_material_is_only_words_in_deck_order(db, user):
    _deck(db, ENTRIES)
    fresh = tb.new_items(db, user, 10, None)
    assert [item.pt for item in fresh] == WORDS


def test_phrases_leave_the_reviews_but_keep_their_progress(db, user):
    items = _deck(db, ENTRIES)
    _review_all(db, user, items)

    due = tb.due_states(db, user, datetime.now(timezone.utc), 50, None)
    assert sorted(db.get(Item, state.item_id).pt for state in due) == sorted(WORDS)
    # Nic nie zostało skasowane — stany zwrotów leżą w bazie jak leżały.
    assert db.query(UserItemState).count() == len(ENTRIES)


def test_the_counter_says_what_the_session_will_give(client, registered, db, user):
    items = _deck(db, ENTRIES)
    _review_all(db, user, items)

    summary = client.get("/api/study/queue/summary").json()
    assert summary["due"] == len(WORDS)
    assert "set_aside" not in summary

    session = client.post("/api/study/sessions", json={"new_limit": 0, "modes": ["flashcard"]}).json()
    assert session["planned_count"] == summary["due"]
    assert {task["pt"] for task in session["tasks"]} <= set(WORDS)


def test_the_deck_list_counts_only_words(client, registered, db, user):
    items = _deck(db, ENTRIES)
    _review_all(db, user, items)
    deck = next(d for d in client.get("/api/decks").json() if d["name"] == "Słowa i zwroty")
    assert deck["total"] == len(WORDS)
    assert deck["due"] == len(WORDS)
    assert deck["learned"] == len(WORDS)

    detail = client.get(f"/api/decks/{deck['id']}").json()
    assert [item["pt"] for item in detail["items"]] == WORDS


def test_a_deck_with_hardly_any_words_is_not_listed(client, registered, db):
    """Talia „W pracy" z jednym słowem po odsianiu zwrotów wyglądała na zepsutą."""
    _deck(db, [("quanto custa?", "phrase"), ("por favor", "phrase"), ("sim", "word")], name="Zwroty")
    _deck(db, [(f"palavra{n}", "word") for n in range(5)], name="Dom", position=2)
    names = [d["name"] for d in client.get("/api/decks").json()]
    assert "Zwroty" not in names
    assert "Dom" in names


def test_an_empty_own_deck_stays_listed(client, registered):
    """Pusta własna talia dopiero czeka na słowa — nie wolno jej schować."""
    client.post("/api/decks", json={"name": "Moje"})
    assert "Moje" in [d["name"] for d in client.get("/api/decks").json()]


def test_dictionary_lists_only_words(client, registered, db):
    _deck(db, ENTRIES)
    body = client.get("/api/items?per_page=100").json()
    assert sorted(item["pt"] for item in body["items"]) == sorted(WORDS)
    assert body["total"] == len(WORDS)


def test_only_words_can_be_added(client, registered):
    assert client.post("/api/items", json={"pt": "mesa", "pl": "stół"}).status_code == 201
    refused = client.post("/api/items", json={"pt": "quanto custa?", "pl": "ile?", "type": "phrase"})
    assert refused.status_code == 422


def test_production_unlocks_only_for_words(db, user):
    items = _deck(db, ENTRIES)
    _review_all(db, user, items)
    for state in db.query(UserItemState).all():
        state.correct_reps = 5
    db.commit()
    tb.unlock_production(db, user, datetime.now(timezone.utc))
    produced = db.query(UserItemState).filter(UserItemState.direction == "production").all()
    assert sorted(db.get(Item, s.item_id).pt for s in produced) == sorted(WORDS)


def test_settings_no_longer_offer_a_focus(client, registered):
    assert "content_focus" not in client.get("/api/settings").json()


def test_lessons_are_gone(client, registered):
    assert client.get("/api/lessons").status_code == 404
