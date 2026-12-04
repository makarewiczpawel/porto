"""„Mów na głos” — pytania w stylu metody Callana, ułożone ze znanych słów.

Prototyp. Aplikacja czyta pytanie po portugalsku, uczeń odpowiada na głos
pełnym zdaniem, potem słyszy wzorcową odpowiedź i sam ocenia, jak poszło.
Jak u Callana, pytanie podsuwa słowa do odpowiedzi — sztuką jest ułożyć
je szybko i w całości, a nie przypomnieć sobie słówko.

Pytania powstają ze **stałych schematów**, a nie z modelu językowego:
każde zdanie jest przewidywalne, poprawne po europejsku i nic nie kosztuje.
Do schematów trafiają wyłącznie słowa, które uczeń już zaczął — tryb ma
automatyzować znane słownictwo, a nie wprowadzać nowe.

Trzy schematy:

- **É um…?** — na ekranie polskie słowo („to jest: stół”), w uchu pytanie
  „É uma cadeira?”. Odpowiedź: „Não, não é uma cadeira. É uma mesa.” albo
  „Sim, é uma mesa.” Ćwiczy rzeczownik z rodzajnikiem i przeczenie —
  klasyczny początek Callana. Bez „isto”: po portugalsku o ludziach tak się
  nie mówi, a „é” pasuje i do stołu, i do sąsiada.
- **Gostas de… / Queres…?** — czasownik w naturalnym zestawieniu
  („beber café”), odpowiedź na „tak” albo „nie”, wskazane na ekranie.
- **Quanto é…?** — dodawanie na liczebnikach do dziesięciu.
"""

from __future__ import annotations

import random
import uuid
from dataclasses import asdict, dataclass

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Deck, DeckItem, Item, User, UserItemState
from app.services import tts

# Czasowniki, które mają sens w „Gostas de…?” i „Queres…?”, każdy z naturalnym
# dopełnieniem. Ręcznie, bo „Gostas de poder?” albo „Queres abrir?” nic nie
# znaczą — lepiej mniej pytań niż pytania, których nikt by nie zadał.
# Trzecia pozycja to polski odpowiednik po przeczeniu — „nie lubię pić kawy”,
# nie „kawę”: dopełnienie po „nie” idzie w dopełniacz.
VERB_PHRASES: dict[str, tuple[str, str, str]] = {
    "andar": ("andar a pé", "chodzić pieszo", "chodzić pieszo"),
    "aprender": ("aprender português", "uczyć się portugalskiego", "uczyć się portugalskiego"),
    "beber": ("beber café", "pić kawę", "pić kawy"),
    "comer": ("comer peixe", "jeść ryby", "jeść ryb"),
    "comprar": ("comprar roupa", "kupować ubrania", "kupować ubrań"),
    "falar": ("falar português", "mówić po portugalsku", "mówić po portugalsku"),
    "morar": ("morar em Lisboa", "mieszkać w Lizbonie", "mieszkać w Lizbonie"),
    "trabalhar": ("trabalhar ao fim de semana", "pracować w weekend", "pracować w weekend"),
    "viajar": ("viajar de comboio", "podróżować pociągiem", "podróżować pociągiem"),
    "ver": ("ver televisão", "oglądać telewizję", "oglądać telewizji"),
}

# Talie, których rzeczowniki nie pasują do „É um…?”: „É uma quinta-feira?”
# i „É um inverno?” nie brzmią jak pytanie o to, co widać.
SKIP_DECKS = {"liczby-i-czas", "pogoda"}
# Rzeczowniki niepoliczalne — „É um arroz?” to błąd, nie ćwiczenie.
MASS_NOUNS = {
    "arroz", "carne", "cerveja", "vinho", "água", "pão", "queijo", "fiambre",
    "presunto", "bacalhau", "peixe", "açúcar", "leite", "dinheiro", "trabalho",
    "febre",
}

NUMBERS = {
    "um": 1, "dois": 2, "três": 3, "quatro": 4, "cinco": 5,
    "seis": 6, "sete": 7, "oito": 8, "nove": 9, "dez": 10,
}
NUMBER_WORDS = {value: word for word, value in NUMBERS.items()}
POLISH_NUMBERS = {
    1: "jeden", 2: "dwa", 3: "trzy", 4: "cztery", 5: "pięć",
    6: "sześć", 7: "siedem", 8: "osiem", 9: "dziewięć", 10: "dziesięć",
}


@dataclass
class Drill:
    id: str
    pattern: str
    # Co stoi na ekranie, zanim padnie pytanie: „to jest: stół” albo
    # „odpowiedz: tak”. Zastępuje lektora, który wskazuje przedmiot palcem.
    cue_label: str
    cue: str
    question_pt: str
    question_pl: str
    answer_pt: str
    answer_pl: str
    item_id: str | None = None
    question_audio: str | None = None
    answer_audio: str | None = None

    def as_dict(self) -> dict:
        return asdict(self)


def indefinite(gender: str) -> str:
    return "uma" if gender == "f" else "um"


def noun_drill(target: Item, other: Item | None, rng: random.Random) -> Drill:
    """„É um…?” — pytanie raz z właściwym słowem, raz z innym z tej samej talii."""
    right = f"{indefinite(target.gender)} {target.pt}"
    if other is not None and rng.random() < 0.6:
        wrong = f"{indefinite(other.gender)} {other.pt}"
        return Drill(
            id=uuid.uuid4().hex,
            pattern="isto",
            cue_label="To jest",
            cue=target.pl,
            question_pt=f"É {wrong}?",
            question_pl=f"Czy to jest {other.pl}?",
            answer_pt=f"Não, não é {wrong}. É {right}.",
            answer_pl=f"Nie, to nie jest {other.pl}. To jest {target.pl}.",
            item_id=str(target.id),
        )
    return Drill(
        id=uuid.uuid4().hex,
        pattern="isto",
        cue_label="To jest",
        cue=target.pl,
        question_pt=f"É {right}?",
        question_pl=f"Czy to jest {target.pl}?",
        answer_pt=f"Sim, é {right}.",
        answer_pl=f"Tak, to jest {target.pl}.",
        item_id=str(target.id),
    )


def verb_drill(item: Item, rng: random.Random) -> Drill:
    phrase, phrase_pl, negated_pl = VERB_PHRASES[item.pt]
    yes = rng.random() < 0.5
    if rng.random() < 0.5:
        question, question_pl = f"Gostas de {phrase}?", f"Lubisz {phrase_pl}?"
        answer = f"Sim, gosto de {phrase}." if yes else f"Não, não gosto de {phrase}."
        answer_pl = f"Tak, lubię {phrase_pl}." if yes else f"Nie, nie lubię {negated_pl}."
    else:
        question, question_pl = f"Queres {phrase}?", f"Chcesz {phrase_pl}?"
        answer = f"Sim, quero {phrase}." if yes else f"Não, não quero {phrase}."
        answer_pl = f"Tak, chcę {phrase_pl}." if yes else f"Nie, nie chcę {negated_pl}."
    return Drill(
        id=uuid.uuid4().hex,
        pattern="verbo",
        cue_label="Odpowiedz",
        cue="tak" if yes else "nie",
        question_pt=question,
        question_pl=question_pl,
        answer_pt=answer,
        answer_pl=answer_pl,
        item_id=str(item.id),
    )


def sum_drill(known: list[int], rng: random.Random) -> Drill | None:
    """„Quanto é dois mais três?” — tylko na liczebnikach, które uczeń zna."""
    pairs = [(a, b) for a in known for b in known if a + b in known and a + b <= 10]
    if not pairs:
        return None
    a, b = rng.choice(pairs)
    total = a + b
    verb = "é" if total == 1 else "são"
    return Drill(
        id=uuid.uuid4().hex,
        pattern="contas",
        cue_label="Policz",
        cue=f"{a} + {b}",
        question_pt=f"Quanto é {NUMBER_WORDS[a]} mais {NUMBER_WORDS[b]}?",
        question_pl=f"Ile to {POLISH_NUMBERS[a]} plus {POLISH_NUMBERS[b]}?",
        answer_pt=f"{NUMBER_WORDS[a].capitalize()} mais {NUMBER_WORDS[b]} {verb} {NUMBER_WORDS[total]}.",
        answer_pl=f"{POLISH_NUMBERS[a].capitalize()} plus {POLISH_NUMBERS[b]} to {POLISH_NUMBERS[total]}.",
    )


def started_words(db: Session, user: User) -> list[Item]:
    """Słowa, które uczeń już zaczął — tylko z nich wolno budować pytania."""
    return list(
        db.execute(
            select(Item)
            .join(UserItemState, UserItemState.item_id == Item.id)
            .where(
                UserItemState.user_id == user.id,
                UserItemState.direction == "recognition",
                Item.type == "word",
                Item.verified.is_(True),
            )
        )
        .scalars()
        .unique()
        .all()
    )


def build_drills(db: Session, user: User, count: int = 12, seed: int | None = None) -> list[Drill]:
    rng = random.Random(seed)
    words = started_words(db, user)

    nouns = [
        w
        for w in words
        if w.part_of_speech == "noun"
        and w.article in ("o", "a")
        and w.gender in ("m", "f")
        and w.pt not in MASS_NOUNS
    ]
    verbs = [w for w in words if w.part_of_speech == "verb" and w.pt in VERB_PHRASES]
    known_numbers = sorted({NUMBERS[w.pt] for w in words if w.pt in NUMBERS})

    # Fałszywy kandydat w „É um…?” pochodzi z tej samej talii co słowo:
    # „to jest stół — czy to krzesło?” brzmi jak pytanie, „czy to wtorek?” nie.
    deck_of: dict[uuid.UUID, uuid.UUID] = {}
    skipped: set[uuid.UUID] = set()
    if nouns:
        for item_id, deck_id, slug in db.execute(
            select(DeckItem.item_id, DeckItem.deck_id, Deck.slug)
            .join(Deck, Deck.id == DeckItem.deck_id)
            .where(DeckItem.item_id.in_([n.id for n in nouns]))
        ).all():
            deck_of.setdefault(item_id, deck_id)
            if slug in SKIP_DECKS:
                skipped.add(item_id)
        nouns = [n for n in nouns if n.id not in skipped]

    def neighbour(target: Item) -> Item | None:
        same = [n for n in nouns if n.id != target.id and deck_of.get(n.id) == deck_of.get(target.id)]
        pool = same or [n for n in nouns if n.id != target.id]
        return rng.choice(pool) if pool else None

    drills: list[Drill] = []
    rng.shuffle(nouns)
    rng.shuffle(verbs)
    # Proporcje jak w lekcji: najwięcej „É um…?”, kilka czasowników, liczenie
    # na przerywnik. Gdy czegoś brakuje, resztę dopełniają rzeczowniki.
    want_verbs = min(len(verbs), max(2, count // 4))
    want_sums = 2 if len(known_numbers) >= 3 else 0
    want_nouns = count - want_verbs - want_sums

    for target in nouns[:want_nouns]:
        drills.append(noun_drill(target, neighbour(target), rng))
    for verb in verbs[:want_verbs]:
        drills.append(verb_drill(verb, rng))
    for _ in range(want_sums):
        drill = sum_drill(known_numbers, rng)
        if drill:
            drills.append(drill)

    rng.shuffle(drills)
    return drills[:count]


def attach_audio(db: Session, drills: list[Drill], voice: str) -> list[str]:
    """Dokleja adresy nagrań, które już są; zwraca teksty do dogrania w tle.

    Pytanie bez nagrania i tak zabrzmi — ekran sięga wtedy po głos telefonu —
    ale po pierwszym razie nagranie jest już w bazie i następna sesja ma
    właściwy głos.
    """
    keys = {}
    for drill in drills:
        for text in (drill.question_pt, drill.answer_pt):
            keys[text] = tts.cache_key(text, voice, 1.0)
    have = tts.existing_urls(db, list(keys.values()))
    missing: list[str] = []
    for drill in drills:
        q, a = keys[drill.question_pt], keys[drill.answer_pt]
        drill.question_audio = tts.audio_url(q) if q in have else None
        drill.answer_audio = tts.audio_url(a) if a in have else None
        for text, key in ((drill.question_pt, q), (drill.answer_pt, a)):
            if key not in have and text not in missing:
                missing.append(text)
    return missing
