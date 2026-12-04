"""„Mów na głos” — pytania w stylu Callana ze znanych słów."""

import random
from datetime import datetime, timezone

import pytest

from app.models import Deck, DeckItem, Item, User, UserItemState
from app.services import speaking, tts
from tests.test_tts import FakeProvider


@pytest.fixture
def user(db, registered) -> User:
    return db.get(User, registered["user"]["id"])


def _word(db, pt, pl, pos, article=None, gender=None, deck=None, position=0):
    item = Item(pt=pt, pl=pl, type="word", part_of_speech=pos, article=article, gender=gender,
                cefr_level="A1", source="seed", verified=True)
    db.add(item)
    db.flush()
    if deck is not None:
        db.add(DeckItem(deck_id=deck.id, item_id=item.id, position=position))
    return item


def _start(db, user, items):
    now = datetime.now(timezone.utc)
    for item in items:
        db.add(UserItemState(user_id=user.id, item_id=item.id, direction="recognition",
                             state="review", due=now, stability=5.0, difficulty=5.0))
    db.commit()


# ── schematy ──────────────────────────────────────────────────────────────
def test_noun_question_uses_the_right_article_and_negation():
    table = Item(pt="mesa", pl="stół", gender="f")
    chair = Item(pt="banco", pl="ławka", gender="m")
    table.id, chair.id = 1, 2
    rng = random.Random(1)
    drills = [speaking.noun_drill(table, chair, rng) for _ in range(20)]
    negative = next(d for d in drills if d.answer_pt.startswith("Não"))
    assert negative.question_pt == "É um banco?"
    assert negative.answer_pt == "Não, não é um banco. É uma mesa."
    assert negative.cue == "stół"
    positive = next(d for d in drills if d.answer_pt.startswith("Sim"))
    assert positive.question_pt == "É uma mesa?"
    assert positive.answer_pt == "Sim, é uma mesa."


def test_verb_answers_follow_the_cue_and_polish_negation():
    coffee = Item(pt="beber", pl="pić")
    coffee.id = 3
    drills = [speaking.verb_drill(coffee, random.Random(seed)) for seed in range(40)]
    for drill in drills:
        if drill.cue == "nie":
            assert drill.answer_pt.startswith("Não, não ")
            assert "kawy" in drill.answer_pl, "po „nie” dopełnienie idzie w dopełniacz"
        else:
            assert drill.answer_pt.startswith("Sim, ")
            assert "kawę" in drill.answer_pl
    assert {d.question_pt for d in drills} == {"Gostas de beber café?", "Queres beber café?"}


def test_sums_stay_within_known_numbers():
    for seed in range(30):
        drill = speaking.sum_drill([1, 2, 3, 5], random.Random(seed))
        assert drill is not None
        a, b = (int(x) for x in drill.cue.split(" + "))
        assert a + b in {2, 3, 5}
    assert speaking.sum_drill([7, 8], random.Random(0)) is None


def test_one_plus_one_uses_the_plural_verb():
    drill = speaking.sum_drill([1, 2], random.Random(0))
    assert drill.answer_pt == "Um mais um são dois."


# ── budowa zestawu ────────────────────────────────────────────────────────
def test_drills_use_only_words_already_started(db, user):
    deck = Deck(slug="dom", name="Dom", position=1, is_shared=True)
    db.add(deck)
    db.flush()
    known = [_word(db, f"coisa{n}", f"rzecz{n}", "noun", "a", "f", deck, n) for n in range(6)]
    unknown = [_word(db, f"novo{n}", f"nowe{n}", "noun", "o", "m", deck, 10 + n) for n in range(6)]
    beber = _word(db, "beber", "pić", "verb")
    _start(db, user, [*known, beber])

    drills = speaking.build_drills(db, user, count=8, seed=3)
    text = " ".join(d.question_pt + " " + d.answer_pt for d in drills)
    assert drills
    assert all(f"novo{n}" not in text for n in range(6)), "nieznane słowa nie trafiają do pytań"
    assert any(d.pattern == "verbo" for d in drills)


def test_wrong_candidate_comes_from_the_same_deck(db, user):
    home = Deck(slug="dom", name="Dom", position=1, is_shared=True)
    food = Deck(slug="jedzenie", name="Jedzenie", position=2, is_shared=True)
    db.add_all([home, food])
    db.flush()
    home_words = [_word(db, f"casa{n}", f"dom{n}", "noun", "a", "f", home, n) for n in range(3)]
    food_words = [_word(db, f"prato{n}", f"danie{n}", "noun", "o", "m", food, n) for n in range(3)]
    _start(db, user, [*home_words, *food_words])

    for drill in speaking.build_drills(db, user, count=12, seed=5):
        if drill.answer_pt.startswith("Não"):
            target_is_home = "casa" in drill.answer_pt.split("É ")[1]
            wrong_is_home = "casa" in drill.question_pt
            assert target_is_home == wrong_is_home


def test_endpoint_returns_drills_with_text_and_cue(client, db, user):
    deck = Deck(slug="dom", name="Dom", position=1, is_shared=True)
    db.add(deck)
    db.flush()
    _start(db, user, [_word(db, f"coisa{n}", f"rzecz{n}", "noun", "a", "f", deck, n) for n in range(5)])

    body = client.get("/api/speaking/drill?count=5").json()
    assert body["known_words"] == 5
    assert len(body["drills"]) == 5
    first = body["drills"][0]
    assert first["question_pt"].endswith("?")
    assert first["cue_label"] == "To jest"
    # Bez klucza TTS nagrań nie ma — ekran zagra głosem telefonu.
    assert first["question_audio"] is None


def test_new_account_gets_no_drills(client, registered):
    body = client.get("/api/speaking/drill").json()
    assert body == {"drills": [], "known_words": 0}


def test_time_words_and_mass_nouns_are_left_out(db, user):
    """„É uma quinta-feira?” ani „É um arroz?” nie są pytaniami, które ktoś zadaje."""
    time = Deck(slug="liczby-i-czas", name="Czas", position=1, is_shared=True)
    food = Deck(slug="jedzenie", name="Jedzenie", position=2, is_shared=True)
    db.add_all([time, food])
    db.flush()
    words = [
        _word(db, "quinta-feira", "czwartek", "noun", "a", "f", time, 0),
        _word(db, "arroz", "ryż", "noun", "o", "m", food, 0),
        _word(db, "prato", "talerz", "noun", "o", "m", food, 1),
        _word(db, "garfo", "widelec", "noun", "o", "m", food, 2),
    ]
    _start(db, user, words)
    text = " ".join(d.question_pt + d.answer_pt for d in speaking.build_drills(db, user, count=10, seed=1))
    assert "quinta-feira" not in text
    assert "arroz" not in text
    assert "prato" in text or "garfo" in text



def test_questions_sound_in_the_settings_voice_from_the_first_time(client, db, user, monkeypatch):
    """Regresja: nagrania dogrywały się w tle, więc pierwszy zestaw czytał
    głos wbudowany w telefon — inny niż męski głos fiszek."""
    provider = FakeProvider()
    monkeypatch.setattr(tts, "get_provider", lambda: provider)
    monkeypatch.setattr(tts, "is_configured", lambda: True)
    deck = Deck(slug="dom", name="Dom", position=1, is_shared=True)
    db.add(deck)
    db.flush()
    _start(db, user, [_word(db, f"coisa{n}", f"rzecz{n}", "noun", "a", "f", deck, n) for n in range(4)])

    body = client.get("/api/speaking/drill?count=4").json()
    assert all(d["question_audio"] and d["answer_audio"] for d in body["drills"])
    voice = client.get("/api/settings").json()["tts_voice"]
    assert {call[1] for call in provider.calls} == {voice}, "ten sam głos co w ustawieniach"

    calls = len(provider.calls)
    client.get("/api/speaking/drill?count=4")
    assert len(provider.calls) <= calls + 8, "raz nagrane zdania nie są nagrywane drugi raz"


def test_a_failed_recording_does_not_break_the_set(client, db, user, monkeypatch):
    monkeypatch.setattr(tts, "get_provider", lambda: FakeProvider(fail=tts.TTSError("sieć")))
    monkeypatch.setattr(tts, "is_configured", lambda: True)
    deck = Deck(slug="dom", name="Dom", position=1, is_shared=True)
    db.add(deck)
    db.flush()
    _start(db, user, [_word(db, f"coisa{n}", f"rzecz{n}", "noun", "a", "f", deck, n) for n in range(4)])

    body = client.get("/api/speaking/drill?count=4").json()
    assert len(body["drills"]) == 4
    assert all(d["question_audio"] is None for d in body["drills"])
