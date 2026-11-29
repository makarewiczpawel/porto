"""Punkty, poziomy i odznaki — liczone z historii, bez osobnego zapisu."""

from datetime import date, datetime, timedelta, timezone

import pytest

from app.models import DailyStat, Deck, DeckItem, Item, StudySession, User, UserItemState
from app.services import motivation
from app.services import stats as stats_service
from tests.conftest import make_items


@pytest.fixture
def user(db, registered) -> User:
    return db.get(User, registered["user"]["id"])


def _today(user) -> date:
    return stats_service.local_day(user, datetime.now(timezone.utc))


def _day(db, user, day, reviews, correct, goal_met):
    db.add(DailyStat(user_id=user.id, date=day, reviews_count=reviews, correct_count=correct,
                     goal_met=goal_met))


# ── reguły ────────────────────────────────────────────────────────────────
def test_each_level_costs_a_hundred_more_than_the_last():
    assert [motivation.level_floor(n) for n in range(1, 6)] == [0, 100, 300, 600, 1000]
    assert motivation.level_for(0) == 1
    assert motivation.level_for(99) == 1
    assert motivation.level_for(100) == 2
    assert motivation.level_for(1000) == 5


def test_titles_grow_with_the_level():
    assert motivation.title_for(1)[0] == "Turista"
    assert motivation.title_for(4)[0] == "Visitante"
    assert motivation.title_for(16)[0] == "Tripeiro"
    assert motivation.title_for(60)[0] == "Português de gema"


def test_wrong_answers_still_earn_something():
    """Inaczej trudne słowa karałyby za to, że się ich uczysz."""
    assert motivation.session_xp(10, 10, False) == 100
    assert motivation.session_xp(10, 0, False) == 40
    assert motivation.session_xp(10, 10, True) == 150


def test_longest_run_finds_the_best_streak_not_the_current_one():
    start = date(2026, 1, 1)
    days = {start + timedelta(days=n) for n in (0, 1, 2, 3, 4, 10, 11)}
    assert motivation.longest_run(days) == 5
    assert motivation.longest_run(set()) == 0


# ── przegląd ──────────────────────────────────────────────────────────────
def test_empty_account_starts_at_level_one(client, registered):
    body = client.get("/api/stats/motivation").json()
    assert body["xp"]["total"] == 0
    assert body["xp"]["level"] == 1
    assert body["xp"]["title"] == "Turista"
    assert all(badge["tier"] == 0 for badge in body["badges"])
    assert len(body["week"]) == 7
    # Pierwszy cel na pustym koncie jest blisko, a nie „10 000 odpowiedzi".
    assert body["next_goal"]["badge"] in {"words", "decks", "perfect", "streak"}


def test_xp_comes_from_the_daily_history(client, db, user):
    today = _today(user)
    _day(db, user, today - timedelta(days=1), reviews=20, correct=15, goal_met=True)
    _day(db, user, today, reviews=10, correct=10, goal_met=False)
    db.commit()

    body = client.get("/api/stats/motivation").json()
    yesterday = 15 * 10 + 5 * 4 + 50
    assert body["xp"]["today"] == 100
    assert body["xp"]["total"] == yesterday + 100
    assert body["xp"]["level"] == motivation.level_for(yesterday + 100)
    assert body["week"][-1] == {"date": today.isoformat(), "reviews": 10, "xp": 100, "goal_met": False}
    assert body["week"][-2]["goal_met"] is True


def test_best_streak_survives_a_break(client, db, user):
    today = _today(user)
    for offset in range(20, 12, -1):  # osiem dni z rzędu, dawno
        _day(db, user, today - timedelta(days=offset), 20, 20, True)
    _day(db, user, today, 20, 20, True)
    db.commit()

    body = client.get("/api/stats/motivation").json()
    assert body["streak"] == 1
    assert body["best_streak"] == 8
    streak = next(b for b in body["badges"] if b["id"] == "streak")
    assert streak["tier"] == 2  # 3 i 7 dni
    assert streak["title"] == "Cały tydzień"
    # Najbliższy cel serii liczy się od serii, która trwa — nie od rekordu.
    assert body["next_goal"]["badge"] == "streak"
    assert body["next_goal"]["target"] == 3
    assert body["next_goal"]["missing"] == 2


def test_known_words_and_finished_decks(client, db, user):
    _, items = make_items(db, count=10)
    phrase = Item(pt="quanto custa?", pl="ile?", type="phrase", cefr_level="A1", source="seed", verified=True)
    db.add(phrase)
    db.flush()
    now = datetime.now(timezone.utc)
    for item in [*items, phrase]:
        db.add(UserItemState(user_id=user.id, item_id=item.id, direction="recognition",
                             state="review", due=now, stability=30.0, difficulty=5.0))
    db.commit()

    body = client.get("/api/stats/motivation").json()
    words = next(b for b in body["badges"] if b["id"] == "words")
    assert words["value"] == 10, "zwrot nie liczy się do słownictwa"
    assert words["tier"] == 1
    assert words["next"] == 50
    assert words["progress"] == 0.0
    assert body["words"]["mastered"] == 10
    decks = next(b for b in body["badges"] if b["id"] == "decks")
    assert decks["value"] == 1


def test_a_deck_is_not_finished_until_every_word_is_known(client, db, user):
    _, items = make_items(db, count=6)
    now = datetime.now(timezone.utc)
    for item in items[:5]:
        db.add(UserItemState(user_id=user.id, item_id=item.id, direction="recognition",
                             state="review", due=now, stability=3.0, difficulty=5.0))
    db.commit()
    decks = next(b for b in client.get("/api/stats/motivation").json()["badges"] if b["id"] == "decks")
    assert decks["value"] == 0


def test_perfect_sessions_need_ten_answers_without_a_miss(client, db, user):
    now = datetime.now(timezone.utc)
    db.add_all([
        StudySession(user_id=user.id, finished_at=now, planned_count=12, completed_count=12, correct_count=12),
        StudySession(user_id=user.id, finished_at=now, planned_count=12, completed_count=12, correct_count=11),
        StudySession(user_id=user.id, finished_at=now, planned_count=5, completed_count=5, correct_count=5),
        StudySession(user_id=user.id, finished_at=None, planned_count=12, completed_count=12, correct_count=12),
    ])
    db.commit()
    perfect = next(b for b in client.get("/api/stats/motivation").json()["badges"] if b["id"] == "perfect")
    assert perfect["value"] == 1
    assert perfect["title"] == "Czysta karta"


def test_the_session_summary_says_how_much_it_earned(client, db, user):
    make_items(db, count=3)
    client.patch("/api/settings", json={"daily_goal": 3})
    session = client.post("/api/study/sessions", json={"modes": ["flashcard"]}).json()
    answers = [
        {"index": task["index"], "rating": 3, "elapsed_ms": 1000}
        for task in session["tasks"]
    ]
    client.post(f"/api/study/sessions/{session['id']}/answers", json={"answers": answers})
    summary = client.post(f"/api/study/sessions/{session['id']}/finish").json()

    assert summary["completed_count"] == 3
    # Trzy dobre odpowiedzi i premia, bo właśnie ta sesja domknęła cel dnia.
    assert summary["xp_gained"] == 3 * 10 + 50
    assert client.get("/api/stats/motivation").json()["xp"]["today"] == summary["xp_gained"]
