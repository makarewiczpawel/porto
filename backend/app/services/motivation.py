"""Motywacja: punkty, poziomy, odznaki i najbliższy cel.

Wszystko liczone z tego, co już jest w bazie — dziennych podsumowań, stanów
kart i sesji. Nic tu nie jest zapisywane osobno, więc nie ma czego rozjechać:
punkty to zawsze ta sama funkcja tej samej historii, a odznaka nie może być
„zdobyta" w tabeli i jednocześnie niezasłużona w liczbach.

Zasady punktów są celowo proste, żeby dało się je powiedzieć w jednym zdaniu:
10 za dobrą odpowiedź, 4 za złą (wysiłek też się liczy — inaczej trudne słowa
karałyby za to, że się ich uczysz) i 50 za każdy dzień z wykonanym celem.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Deck, DeckItem, DailyStat, Item, SpeakingRound, StudySession, User, UserItemState
from app.services import stats as stats_service
from app.services.task_builder import MIN_DECK_WORDS

XP_CORRECT = 10
XP_WRONG = 4
XP_GOAL_DAY = 50
# „Mów na głos”: dobra odpowiedź jak dobra fiszka, „prawie” pomiędzy,
# pomyłka jak pomyłka — wysiłek też się liczy.
XP_SPOKEN_GOOD = 10
XP_SPOKEN_ALMOST = 7
XP_SPOKEN_BAD = 4

# Słowo „opanowane" to takie, które wraca rzadziej niż raz na trzy tygodnie —
# wtedy pamięć jest już długoterminowa, a nie wczorajsza.
MASTERED_STABILITY_DAYS = 21

# Doskonała sesja: bez jednej pomyłki, i na tyle długa, żeby to coś znaczyło.
PERFECT_SESSION_MIN = 10

# Tytuły rosną od turysty do kogoś, kto jest stąd. „Tripeiro" to przezwisko
# mieszkańców Porto, „de gema" — rodowity, z krwi i kości.
TITLES: list[tuple[int, str, str]] = [
    (1, "Turista", "Pierwsze dni w Portugalii"),
    (3, "Visitante", "Coraz więcej rozumiesz"),
    (5, "Estudante", "Nauka na poważnie"),
    (8, "Morador", "Tu już się mieszka"),
    (12, "Vizinho", "Sąsiedzi mówią ci „bom dia”"),
    (16, "Tripeiro", "Porto to twoje miasto"),
    (21, "Português de gema", "Stąd, z krwi i kości"),
]


def level_floor(level: int) -> int:
    """Punkty potrzebne, żeby zacząć dany poziom. Każdy kolejny kosztuje 100
    więcej od poprzedniego: 0, 100, 300, 600, 1000… — przy dwudziestu
    powtórkach dziennie to nowy poziom co kilka dni na początku i co
    kilka tygodni później."""
    return 50 * level * (level - 1)


def level_for(xp: int) -> int:
    level = 1
    while level_floor(level + 1) <= xp:
        level += 1
    return level


def title_for(level: int) -> tuple[str, str]:
    current = TITLES[0]
    for entry in TITLES:
        if level >= entry[0]:
            current = entry
    return current[1], current[2]


def xp_of(stat: DailyStat) -> int:
    wrong = max(stat.reviews_count - stat.correct_count, 0)
    return stat.correct_count * XP_CORRECT + wrong * XP_WRONG + (XP_GOAL_DAY if stat.goal_met else 0)


def speaking_xp(good: int, almost: int, bad: int) -> int:
    return good * XP_SPOKEN_GOOD + almost * XP_SPOKEN_ALMOST + bad * XP_SPOKEN_BAD


def session_xp(completed: int, correct: int, goal_reached_now: bool) -> int:
    wrong = max(completed - correct, 0)
    return correct * XP_CORRECT + wrong * XP_WRONG + (XP_GOAL_DAY if goal_reached_now else 0)


def longest_run(days: set[date]) -> int:
    best = 0
    for day in days:
        if day - timedelta(days=1) in days:
            continue
        run = 1
        while day + timedelta(days=run) in days:
            run += 1
        best = max(best, run)
    return best


@dataclass(frozen=True)
class Track:
    id: str
    name: str
    unit: str
    tiers: tuple[int, ...]
    # Nazwy kolejnych stopni — pokazywane, gdy odznaka zostaje zdobyta.
    names: tuple[str, ...]


TRACKS: list[Track] = [
    Track(
        "words",
        "Słownictwo",
        "słów",
        (10, 50, 100, 250, 500, 1000),
        ("Pierwsze słowa", "Pół setki", "Setka", "Ćwierć tysiąca", "Pięćset słów", "Tysiąc słów"),
    ),
    Track(
        "streak",
        "Seria",
        "dni z rzędu",
        (3, 7, 14, 30, 100),
        ("Trzy dni", "Cały tydzień", "Dwa tygodnie", "Miesiąc", "Sto dni"),
    ),
    Track(
        "mastered",
        "Na zawsze",
        "słów opanowanych",
        (10, 50, 150, 400),
        ("Mocne podstawy", "Pamięć długa", "Skarbiec", "Encyklopedia"),
    ),
    Track(
        "answers",
        "Wytrwałość",
        "odpowiedzi",
        (100, 500, 1000, 5000, 10000),
        ("Rozgrzewka", "Na rozpędzie", "Tysiąc odpowiedzi", "Maraton", "Dziesięć tysięcy"),
    ),
    Track(
        "decks",
        "Talie",
        "ukończonych talii",
        (1, 3, 5, 10, 20),
        ("Pierwsza talia", "Trzy talie", "Pięć talii", "Dziesięć talii", "Wszystko"),
    ),
    Track(
        "perfect",
        "Bez pomyłki",
        "sesji bez błędu",
        (1, 5, 20, 50),
        ("Czysta karta", "Pewna ręka", "Precyzja", "Mistrz"),
    ),
    Track(
        "speaking",
        "Na głos",
        "zdań powiedzianych na głos",
        (25, 100, 300, 1000, 3000),
        ("Pierwsze zdania", "Setka na głos", "Rozgadanie", "Tysiąc zdań", "Trzy tysiące zdań"),
    ),
]


def _badge(track: Track, value: int) -> dict:
    reached = sum(1 for tier in track.tiers if value >= tier)
    nxt = track.tiers[reached] if reached < len(track.tiers) else None
    prev = track.tiers[reached - 1] if reached else 0
    return {
        "id": track.id,
        "name": track.name,
        "unit": track.unit,
        "value": value,
        "tiers": list(track.tiers),
        "tier": reached,
        "tier_count": len(track.tiers),
        "title": track.names[reached - 1] if reached else None,
        "next": nxt,
        "next_title": track.names[reached] if nxt is not None else None,
        # Postęp od ostatniego zdobytego stopnia do następnego, 0–1.
        "progress": 1.0 if nxt is None else round((value - prev) / (nxt - prev), 3),
    }


def overview(db: Session, user: User, now: datetime) -> dict:
    today = stats_service.local_day(user, now)
    daily = list(db.execute(select(DailyStat).where(DailyStat.user_id == user.id)).scalars())
    # Punkty z „Mów na głos”, dzień po dniu.
    spoken_xp: dict[date, int] = {}
    spoken = 0
    for row in db.execute(select(SpeakingRound).where(SpeakingRound.user_id == user.id)).scalars():
        spoken_xp[row.date] = spoken_xp.get(row.date, 0) + speaking_xp(row.good, row.almost, row.bad)
        spoken += row.good + row.almost + row.bad

    xp_total = sum(xp_of(stat) for stat in daily) + sum(spoken_xp.values())
    today_row = next((stat for stat in daily if stat.date == today), None)
    xp_today = (xp_of(today_row) if today_row else 0) + spoken_xp.get(today, 0)
    answers = sum(stat.reviews_count for stat in daily)
    goal_days = {stat.date for stat in daily if stat.goal_met}

    level = level_for(xp_total)
    title, subtitle = title_for(level)
    floor, ceiling = level_floor(level), level_floor(level + 1)

    word_states = (
        select(UserItemState)
        .join(Item, Item.id == UserItemState.item_id)
        .where(
            UserItemState.user_id == user.id,
            UserItemState.direction == "recognition",
            Item.type == "word",
        )
    )
    known = db.execute(
        select(func.count()).select_from(word_states.where(UserItemState.state == "review").subquery())
    ).scalar_one()
    mastered = db.execute(
        select(func.count()).select_from(
            word_states.where(
                UserItemState.state == "review",
                UserItemState.stability >= MASTERED_STABILITY_DAYS,
            ).subquery()
        )
    ).scalar_one()
    words_total = db.execute(
        select(func.count()).select_from(Item).where(Item.verified.is_(True), Item.type == "word")
    ).scalar_one()

    # Talia jest ukończona, gdy każde jej słowo jest już w powtórkach.
    deck_words = (
        select(
            DeckItem.deck_id,
            Deck.is_shared,
            func.count(func.distinct(DeckItem.item_id)).label("words"),
        )
        .join(Item, Item.id == DeckItem.item_id)
        .join(Deck, Deck.id == DeckItem.deck_id)
        .where(Item.type == "word", (Deck.is_shared.is_(True)) | (Deck.owner_id == user.id))
        .group_by(DeckItem.deck_id, Deck.is_shared)
        .subquery()
    )
    deck_known = (
        select(DeckItem.deck_id, func.count(func.distinct(DeckItem.item_id)).label("known"))
        .join(Item, Item.id == DeckItem.item_id)
        .join(
            UserItemState,
            (UserItemState.item_id == DeckItem.item_id)
            & (UserItemState.user_id == user.id)
            & (UserItemState.direction == "recognition")
            & (UserItemState.state == "review"),
        )
        .where(Item.type == "word")
        .group_by(DeckItem.deck_id)
        .subquery()
    )
    decks_done = db.execute(
        select(func.count())
        .select_from(deck_words)
        .join(deck_known, deck_known.c.deck_id == deck_words.c.deck_id)
        .where(
            deck_known.c.known >= deck_words.c.words,
            # Liczą się talie z listy talii — resztki po zwrotach nie.
            (deck_words.c.words >= MIN_DECK_WORDS) | deck_words.c.is_shared.is_(False),
        )
    ).scalar_one()

    perfect = db.execute(
        select(func.count())
        .select_from(StudySession)
        .where(
            StudySession.user_id == user.id,
            StudySession.finished_at.is_not(None),
            StudySession.completed_count >= PERFECT_SESSION_MIN,
            StudySession.correct_count >= StudySession.completed_count,
        )
    ).scalar_one()

    streak = stats_service.streak(db, user, today)
    best_streak = max(longest_run(goal_days), streak)

    values = {
        "words": known,
        "streak": best_streak,
        "mastered": mastered,
        "answers": answers,
        "decks": decks_done,
        "perfect": perfect,
        "speaking": spoken,
    }
    badges = [_badge(track, values[track.id]) for track in TRACKS]

    # Najbliższy cel: odznaka najbliżej kolejnego stopnia, liczona tak jak
    # pasek postępu na ekranie — od ostatniego zdobytego stopnia. Seria jest
    # wyjątkiem: liczy się od dzisiejszej serii, nie od rekordu, bo „jeszcze
    # 2 dni do tygodnia" ma sens tylko dla serii, która trwa.
    goals = []
    for badge in badges:
        value = streak if badge["id"] == "streak" else badge["value"]
        ahead = [tier for tier in badge["tiers"] if tier > value]
        if not ahead:
            continue
        target = ahead[0]
        below = [tier for tier in badge["tiers"] if tier <= value]
        start = below[-1] if below else 0
        remaining = 1 - (value - start) / (target - start)
        goals.append((remaining, target - value, badge, target))
    goals.sort(key=lambda entry: (entry[0], entry[1]))
    next_goal = None
    if goals:
        _, missing, badge, target = goals[0]
        track = next(track for track in TRACKS if track.id == badge["id"])
        next_goal = {
            "badge": badge["id"],
            "title": track.names[track.tiers.index(target)],
            "missing": missing,
            "unit": badge["unit"],
            "target": target,
        }

    week = []
    for offset in range(6, -1, -1):
        day = today - timedelta(days=offset)
        row = next((stat for stat in daily if stat.date == day), None)
        week.append(
            {
                "date": day.isoformat(),
                "reviews": row.reviews_count if row else 0,
                "xp": (xp_of(row) if row else 0) + spoken_xp.get(day, 0),
                "goal_met": bool(row and row.goal_met),
            }
        )

    return {
        "xp": {
            "total": xp_total,
            "today": xp_today,
            "level": level,
            "title": title,
            "subtitle": subtitle,
            "level_start": floor,
            "next_level_at": ceiling,
            "progress": round((xp_total - floor) / (ceiling - floor), 3),
        },
        "streak": streak,
        "best_streak": best_streak,
        "words": {"known": known, "mastered": mastered, "total": words_total},
        "badges": badges,
        "next_goal": next_goal,
        "week": week,
    }
