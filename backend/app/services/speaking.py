"""„Mów na głos” — pytania w stylu metody Callana, ułożone ze znanych słów.

Aplikacja czyta pytanie po portugalsku, uczeń odpowiada na głos pełnym
zdaniem, potem słyszy wzorcową odpowiedź i sam ocenia, jak poszło. Jak
u Callana, pytanie podsuwa słowa do odpowiedzi — sztuką jest ułożyć je
szybko i w całości, a nie przypomnieć sobie słówko.

Pytania powstają ze **stałych schematów**, a nie z modelu językowego:
każde zdanie jest przewidywalne, poprawne po europejsku i nic nie kosztuje.
Do schematów trafiają wyłącznie słowa, które uczeń już zaczął — tryb ma
automatyzować znane słownictwo, a nie wprowadzać nowe. Gdzie polska wersja
wymaga odmiany, której nie ma w słowniku (biernik, dopełniacz, miejscownik),
formy są wpisane ręcznie w tabelach poniżej — lepiej mniej pytań niż
pytania z błędem w tłumaczeniu.

Schematy:

- **É um…?** — „É uma cadeira?” → „Não, não é uma cadeira. É uma mesa.”
  Na ekranie polskie słowo („to jest: stół”) zamiast lektora, który
  pokazuje przedmiot palcem.
- **Falas…?** — czas teraźniejszy: „Falas português?” → „Sim, falo
  português.” Najczęstsze pytanie u Callana: o siebie, w pierwszej osobie.
- **Gostas de… / Queres…?** — „Gostas de beber café?” → „Não, não gosto…”
- **Tens…?** — „Tens um carro?” → „Não, não tenho carro.” (w przeczeniu
  bez rodzajnika, tak jak mówi się w Portugalii).
- **Onde está…?** — „Onde está a chave?” → „A chave está em cima da mesa.”
  Na ekranie, gdzie: „na stole”, „pod łóżkiem”.
- **Que horas são?** — „São três horas.” / „É uma hora.”
- **Quanto é…?** — dodawanie na liczebnikach do dziesięciu.

Przy pytaniach tak/nie ekran mówi, jak odpowiedzieć — uczeń nie wymyśla
treści, tylko ćwiczy formę.
"""

from __future__ import annotations

import random
import uuid
from dataclasses import asdict, dataclass

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Deck, DeckItem, Item, User, UserItemState
from app.services import tts


@dataclass(frozen=True)
class Verb:
    """Czasownik z naturalnym dopełnieniem i formami, których potrzebują pytania."""

    complement: str  # „café” — dopełnienie po portugalsku
    tu: str  # „bebes”
    eu: str  # „bebo”
    pl_inf: str  # „pić kawę”
    pl_inf_neg: str  # „pić kawy” — po „nie” dopełnienie idzie w dopełniacz
    pl_ty: str  # „pijesz kawę”
    pl_ja: str  # „piję kawę”
    pl_ja_neg: str  # „piję kawy”
    # Czy pasuje do „Gostas de…?” i „Queres…?”. „Gostas de precisar de ajuda?”
    # nie ma sensu, „Precisas de ajuda?” — jak najbardziej.
    wantable: bool = True


# Ręcznie, bo „Gostas de poder?” albo „Queres abrir?” nic nie znaczą.
VERBS: dict[str, Verb] = {
    "andar": Verb("a pé", "andas", "ando", "chodzić pieszo", "chodzić pieszo",
                  "chodzisz pieszo", "chodzę pieszo", "chodzę pieszo"),
    "aprender": Verb("português", "aprendes", "aprendo", "uczyć się portugalskiego",
                     "uczyć się portugalskiego", "uczysz się portugalskiego",
                     "uczę się portugalskiego", "uczę się portugalskiego"),
    "beber": Verb("café", "bebes", "bebo", "pić kawę", "pić kawy",
                  "pijesz kawę", "piję kawę", "piję kawy"),
    "comer": Verb("peixe", "comes", "como", "jeść ryby", "jeść ryb",
                  "jesz ryby", "jem ryby", "jem ryb"),
    "comprar": Verb("roupa", "compras", "compro", "kupować ubrania", "kupować ubrań",
                    "kupujesz ubrania", "kupuję ubrania", "kupuję ubrań"),
    "falar": Verb("português", "falas", "falo", "mówić po portugalsku", "mówić po portugalsku",
                  "mówisz po portugalsku", "mówię po portugalsku", "mówię po portugalsku"),
    "morar": Verb("em Lisboa", "moras", "moro", "mieszkać w Lizbonie", "mieszkać w Lizbonie",
                  "mieszkasz w Lizbonie", "mieszkam w Lizbonie", "mieszkam w Lizbonie"),
    "trabalhar": Verb("ao fim de semana", "trabalhas", "trabalho", "pracować w weekend",
                      "pracować w weekend", "pracujesz w weekend", "pracuję w weekend",
                      "pracuję w weekend"),
    "viajar": Verb("de comboio", "viajas", "viajo", "podróżować pociągiem",
                   "podróżować pociągiem", "podróżujesz pociągiem", "podróżuję pociągiem",
                   "podróżuję pociągiem"),
    "ver": Verb("televisão", "vês", "vejo", "oglądać telewizję", "oglądać telewizji",
                "oglądasz telewizję", "oglądam telewizję", "oglądam telewizji"),
    "precisar": Verb("de ajuda", "precisas", "preciso", "potrzebować pomocy",
                     "potrzebować pomocy", "potrzebujesz pomocy", "potrzebuję pomocy",
                     "potrzebuję pomocy", wantable=False),
    "perceber": Verb("inglês", "percebes", "percebo", "rozumieć po angielsku",
                     "rozumieć po angielsku", "rozumiesz po angielsku", "rozumiem po angielsku",
                     "rozumiem po angielsku", wantable=False),
}
# Zgodność wstecz: lista czasowników, z których budują się pytania.
VERB_PHRASES = VERBS

# „Tens…?” — co da się mieć. Polskie formy: biernik („masz siostrę?”)
# i dopełniacz po przeczeniu („nie mam siostry”).
POSSESSIONS: dict[str, tuple[str, str]] = {
    "carro": ("samochód", "samochodu"),
    "bicicleta": ("rower", "roweru"),
    "telemóvel": ("komórkę", "komórki"),
    "computador": ("komputer", "komputera"),
    "chave": ("klucz", "klucza"),
    "bilhete": ("bilet", "biletu"),
    "passaporte": ("paszport", "paszportu"),
    "cartão": ("kartę", "karty"),
    "guarda-chuva": ("parasol", "parasola"),
    "mala": ("walizkę", "walizki"),
    "carregador": ("ładowarkę", "ładowarki"),
    "reserva": ("rezerwację", "rezerwacji"),
    "mapa": ("mapę", "mapy"),
    "irmão": ("brata", "brata"),
    "irmã": ("siostrę", "siostry"),
    "filho": ("syna", "syna"),
    "filha": ("córkę", "córki"),
    "namorado": ("chłopaka", "chłopaka"),
    "namorada": ("dziewczynę", "dziewczyny"),
}

# „Onde está…?” — rzeczy, które leżą gdzieś w domu (mianownik po polsku)…
MOVABLE: dict[str, str] = {
    "chave": "klucz", "copo": "szklanka", "prato": "talerz", "garfo": "widelec",
    "faca": "nóż", "colher": "łyżka", "chávena": "filiżanka", "carregador": "ładowarka",
    "telemóvel": "telefon", "toalha": "ręcznik", "mala": "walizka", "mapa": "mapa",
    "bilhete": "bilet", "cartão": "karta", "saco": "torba", "passaporte": "paszport",
    "guarda-chuva": "parasol", "comprimido": "tabletka",
}
# …i miejsca, gdzie leżą: po portugalsku z zakończeniem „da”/„do”, po polsku
# każdy przyimek z własnym przypadkiem.
PLACES: dict[str, dict[str, tuple[str, str]]] = {
    "mesa": {"on": ("em cima da mesa", "na stole"), "under": ("debaixo da mesa", "pod stołem"),
             "beside": ("ao lado da mesa", "obok stołu")},
    "cama": {"on": ("em cima da cama", "na łóżku"), "under": ("debaixo da cama", "pod łóżkiem"),
             "beside": ("ao lado da cama", "obok łóżka")},
    "sofá": {"on": ("em cima do sofá", "na kanapie"), "under": ("debaixo do sofá", "pod kanapą"),
             "beside": ("ao lado do sofá", "obok kanapy")},
    "cadeira": {"on": ("em cima da cadeira", "na krześle"),
                "under": ("debaixo da cadeira", "pod krzesłem"),
                "beside": ("ao lado da cadeira", "obok krzesła")},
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
# „Que horas são?” — godzina po polsku to liczebnik porządkowy: „jest trzecia”.
POLISH_HOURS = {
    1: "pierwsza", 2: "druga", 3: "trzecia", 4: "czwarta", 5: "piąta",
    6: "szósta", 7: "siódma", 8: "ósma", 9: "dziewiąta", 10: "dziesiąta",
}
# Godzina 1 i 2 mają rodzaj żeński („uma hora”, „duas horas”).
HOUR_WORDS = {**NUMBER_WORDS, 1: "uma", 2: "duas"}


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


def _new(pattern: str, cue_label: str, cue: str, q: str, q_pl: str, a: str, a_pl: str, item: Item | None) -> Drill:
    return Drill(
        id=uuid.uuid4().hex,
        pattern=pattern,
        cue_label=cue_label,
        cue=cue,
        question_pt=q,
        question_pl=q_pl,
        answer_pt=a,
        answer_pl=a_pl,
        item_id=str(item.id) if item is not None and item.id is not None else None,
    )


def indefinite(gender: str) -> str:
    return "uma" if gender == "f" else "um"


def capitalize(text: str) -> str:
    return text[:1].upper() + text[1:]


def first_meaning(pl: str) -> str:
    """„menu, karta dań” → „menu”: w zdaniu jedno znaczenie, nie lista."""
    return pl.replace(";", ",").split(",")[0].strip()


# ── schematy ──────────────────────────────────────────────────────────────
def noun_drill(target: Item, other: Item | None, rng: random.Random) -> Drill:
    """„É um…?” — pytanie raz z właściwym słowem, raz z innym z tej samej talii."""
    right = f"{indefinite(target.gender)} {target.pt}"
    this_pl = first_meaning(target.pl)
    if other is not None and rng.random() < 0.6:
        wrong = f"{indefinite(other.gender)} {other.pt}"
        other_pl = first_meaning(other.pl)
        return _new("isto", "To jest", target.pl, f"É {wrong}?", f"Czy to jest {other_pl}?",
                    f"Não, não é {wrong}. É {right}.",
                    f"Nie, to nie jest {other_pl}. To jest {this_pl}.", target)
    return _new("isto", "To jest", target.pl, f"É {right}?", f"Czy to jest {this_pl}?",
                f"Sim, é {right}.", f"Tak, to jest {this_pl}.", target)


def verb_drill(item: Item, rng: random.Random) -> Drill:
    """„Gostas de… / Queres…?” — czasownik w bezokoliczniku po „lubić”/„chcieć”."""
    v = VERBS[item.pt]
    phrase = f"{item.pt} {v.complement}"
    yes = rng.random() < 0.5
    if rng.random() < 0.5:
        q, q_pl = f"Gostas de {phrase}?", f"Lubisz {v.pl_inf}?"
        a = f"Sim, gosto de {phrase}." if yes else f"Não, não gosto de {phrase}."
        a_pl = f"Tak, lubię {v.pl_inf}." if yes else f"Nie, nie lubię {v.pl_inf_neg}."
    else:
        q, q_pl = f"Queres {phrase}?", f"Chcesz {v.pl_inf}?"
        a = f"Sim, quero {phrase}." if yes else f"Não, não quero {phrase}."
        a_pl = f"Tak, chcę {v.pl_inf}." if yes else f"Nie, nie chcę {v.pl_inf_neg}."
    return _new("verbo", "Odpowiedz", "tak" if yes else "nie", q, q_pl, a, a_pl, item)


def present_drill(item: Item, rng: random.Random) -> Drill:
    """„Falas português?” → „Sim, falo português.” — pytanie o siebie."""
    v = VERBS[item.pt]
    yes = rng.random() < 0.5
    q = f"{capitalize(v.tu)} {v.complement}?"
    a = f"Sim, {v.eu} {v.complement}." if yes else f"Não, não {v.eu} {v.complement}."
    a_pl = f"Tak, {v.pl_ja}." if yes else f"Nie, nie {v.pl_ja_neg}."
    return _new("presente", "Odpowiedz", "tak" if yes else "nie", q,
                f"{capitalize(v.pl_ty)}?", a, a_pl, item)


def have_drill(item: Item, rng: random.Random) -> Drill:
    """„Tens um carro?” → „Sim, tenho um carro.” / „Não, não tenho carro.”"""
    accusative, genitive = POSSESSIONS[item.pt]
    yes = rng.random() < 0.5
    thing = f"{indefinite(item.gender)} {item.pt}"
    a = f"Sim, tenho {thing}." if yes else f"Não, não tenho {item.pt}."
    a_pl = f"Tak, mam {accusative}." if yes else f"Nie, nie mam {genitive}."
    return _new("ter", "Odpowiedz", "tak" if yes else "nie", f"Tens {thing}?",
                f"Masz {accusative}?", a, a_pl, item)


def where_drill(item: Item, place: str, rng: random.Random) -> Drill:
    """„Onde está a chave?” → „A chave está em cima da mesa.”"""
    where_pt, where_pl = PLACES[place][rng.choice(["on", "under", "beside"])]
    subject = f"{item.article} {item.pt}"
    subject_pl = MOVABLE[item.pt]
    return _new("onde", "Gdzie", where_pl, f"Onde está {subject}?", f"Gdzie jest {subject_pl}?",
                f"{capitalize(subject)} está {where_pt}.",
                f"{capitalize(subject_pl)} jest {where_pl}.", item)


def time_drill(known: list[int], rng: random.Random) -> Drill | None:
    """„Que horas são?” → „São três horas.” / „É uma hora.”"""
    hours = [n for n in known if 1 <= n <= 10]
    if not hours:
        return None
    hour = rng.choice(hours)
    a = "É uma hora." if hour == 1 else f"São {HOUR_WORDS[hour]} horas."
    return _new("horas", "Która godzina", f"{hour}:00", "Que horas são?", "Która jest godzina?",
                a, f"Jest {POLISH_HOURS[hour]}.", None)


def sum_drill(known: list[int], rng: random.Random) -> Drill | None:
    """„Quanto é dois mais três?” — tylko na liczebnikach, które uczeń zna."""
    pairs = [(a, b) for a in known for b in known if a + b in known and a + b <= 10]
    if not pairs:
        return None
    a, b = rng.choice(pairs)
    total = a + b
    verb = "é" if total == 1 else "são"
    return _new(
        "contas", "Policz", f"{a} + {b}",
        f"Quanto é {NUMBER_WORDS[a]} mais {NUMBER_WORDS[b]}?",
        f"Ile to {POLISH_NUMBERS[a]} plus {POLISH_NUMBERS[b]}?",
        f"{capitalize(NUMBER_WORDS[a])} mais {NUMBER_WORDS[b]} {verb} {NUMBER_WORDS[total]}.",
        f"{capitalize(POLISH_NUMBERS[a])} plus {POLISH_NUMBERS[b]} to {POLISH_NUMBERS[total]}.",
        None,
    )


# ── zestaw ────────────────────────────────────────────────────────────────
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
    by_pt = {w.pt: w for w in words}

    nouns = [
        w
        for w in words
        if w.part_of_speech == "noun"
        and w.article in ("o", "a")
        and w.gender in ("m", "f")
        and w.pt not in MASS_NOUNS
    ]
    verbs = [w for w in words if w.part_of_speech == "verb" and w.pt in VERBS]
    owned = [w for w in words if w.pt in POSSESSIONS and w.gender in ("m", "f")]
    movable = [w for w in words if w.pt in MOVABLE and w.article in ("o", "a")]
    places = [p for p in PLACES if p in by_pt]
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

    for pool in (nouns, verbs, owned, movable):
        rng.shuffle(pool)

    # Ten sam czasownik nie wraca w dwóch schematach jednego zestawu.
    per_pattern = max(1, count // 4)
    present_verbs = verbs[:per_pattern]
    wanted_verbs = [v for v in verbs if v not in present_verbs and VERBS[v.pt].wantable][:per_pattern]

    # Każdy schemat to osobna kolejka kandydatów. Zestaw bierze z nich po
    # kolei, w losowej kolejności schematów — tak, żeby w dwunastu pytaniach
    # było ich jak najwięcej rodzajów, a „É um…?” (najwięcej materiału)
    # dopełniało resztę.
    queues: dict[str, list[Drill]] = {
        "isto": [noun_drill(n, neighbour(n), rng) for n in nouns[:count]],
        "presente": [present_drill(v, rng) for v in present_verbs],
        "verbo": [verb_drill(v, rng) for v in wanted_verbs],
        "ter": [have_drill(w, rng) for w in owned[:3]],
        "onde": [where_drill(w, rng.choice(places), rng) for w in movable[:3]] if places else [],
        "horas": [d for d in (time_drill(known_numbers, rng) for _ in range(2)) if d],
        "contas": [d for d in (sum_drill(known_numbers, rng) for _ in range(2)) if d]
        if len(known_numbers) >= 3
        else [],
    }
    order = [name for name, queue in queues.items() if queue]
    rng.shuffle(order)

    drills: list[Drill] = []
    while len(drills) < count and any(queues[name] for name in order):
        for name in order:
            if queues[name] and len(drills) < count:
                drills.append(queues[name].pop(0))
    rng.shuffle(drills)
    return drills


def attach_audio(db: Session, drills: list[Drill], voice: str) -> list[str]:
    """Dokleja adresy nagrań, które już są; zwraca teksty bez nagrania."""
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
