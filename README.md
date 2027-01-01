# Porto

Prywatna aplikacja webowa (PWA) do codziennej nauki **portugalskiego europejskiego (PT-PT)**.

Fiszki z pojedynczymi słowami, z harmonogramem powtórek (FSRS), ćwiczenia w wielu formach,
quizy, wymowa w głosach pt-PT i system motywacji: poziomy, odznaki, seria dni. Lekcje i zwroty
są na innej platformie — Porto robi jedną rzecz: słownictwo. Aplikacja jest zamknięta — konto zakłada się kodem zaproszenia.

**Status: fazy 1–3 gotowe.** Działa codzienna nauka w siedmiu formach ćwiczeń, harmonogram
FSRS, streak, quizy z historią wyników, słownik z 430 pozycjami, własne słówka i import listy,
wymowa pt-PT, praca bez zasięgu i PWA instalowalna na telefonie.

**Tryby ćwiczeń.** Ten sam materiał wraca w coraz trudniejszej formie, zależnie od tego, jak
dobrze znasz słowo: fiszka → test wyboru → luka w zdaniu → wpisywanie z pamięci. Do tego
dopasowywanie par jako rozgrzewka i rozsypanka słów dla całych zdań. Odpowiedzi pisane mają trzy
wyniki, nie dwa — literówka i brakujący akcent liczą się jako „prawie", wracają szybciej niż
poprawna odpowiedź, ale nie kasują postępu jak błąd.

**Wymowa.** Przy każdym portugalskim słowie i zdaniu jest głośnik: tapnięcie odtwarza,
przytrzymanie zwalnia do 0,75×. Nagrania powstają raz, syntezatorem Google w głosie pt-PT, i
leżą w bazie — odtwarzanie nic nie kosztuje i działa bez zasięgu. Doszedł tryb **ze słuchu**:
pytaniem jest samo nagranie, bez napisu. Gdy nagrania jeszcze nie ma, aplikacja sięga po głos
wbudowany w telefon — ale wyłącznie portugalski europejski; brazylijskiego świadomie nie użyje.

**Bez zasięgu.** Sesja pobiera się w całości i od tej chwili nie potrzebuje serwera: pytania,
odpowiedzi i nagrania leżą na urządzeniu, ocena dzieje się lokalnie. Odpowiedzi czekają w
kolejce i dosyłają się same, gdy wróci sieć — także po zamknięciu i ponownym otwarciu
aplikacji. Bezpieczne dzięki idempotencji z fazy 1: ta sama partia wysłana dwa razy nie liczy
się podwójnie.

**Własne słówka.** Pojedyncze pozycje z formularza albo cała lista wklejona z arkusza. Import
rozpoznaje przecinki, średniki i tabulatory, sam zgaduje typ pozycji, a wiersz z błędem
raportuje z numerem zamiast przerywać całość.

**Quizy.** Sprawdzian niezależny od harmonogramu: quiz mierzy, nie uczy, więc domyślnie nie
przesuwa żadnej karty. Pomyłki można jednym kliknięciem dorzucić do jutrzejszej kolejki.

## Dokumentacja

| Dokument | Zawartość |
|---|---|
| [`docs/PRD.md`](docs/PRD.md) | Pełna specyfikacja: cele, stack, model danych, endpointy, 55 funkcjonalności, plan faz |
| [`docs/PLAN.md`](docs/PLAN.md) | Plan wykonawczy z zadaniami i punktami kontrolnymi per faza |
| [`docs/mockup.html`](docs/mockup.html) | Klikalny prototyp interfejsu (otwórz w przeglądarce) |

## Podejście do nauki

Porto uczy **pojedynczych słów**. Zwroty, dialogi i gramatyka są na innej
platformie, więc tu nie konkurują o uwagę.

Jeden warunek (`task_builder.is_word`, czyli `Item.type == "word"`) obsługuje
nowe karty, powtórki, liczniki, listę talii, słownik, quizy i odblokowanie
kierunku PL→PT — licznik „powtórek na dziś” mówi dokładnie to, co potem dostaje
sesja. Jednostki słownika z kilku wyrazów („casa de banho”, „fim de semana”) są
słowami: po polsku to jedno słowo.

Zwroty i zdania z dawnej bazy **nie zostały skasowane** — leżą w bazie razem
z postępem w FSRS, tylko nie wchodzą do nauki. Wspólna talia, w której po ich
odsianiu zostało mniej niż pięć słów (`MIN_DECK_WORDS`), znika z listy talii;
jej słowa dalej są w nauce i w słowniku. Nowej pozycji innego typu nie da się już
dodać: formularz i generator AI przyjmują tylko słowa, a import odkłada zdania
i zadeklarowane zwroty do raportu z numerem wiersza.

### Techniki nauki i badania, na których stoją

| Co robi Porto | Na czym to oparte | Siła dowodów |
|---|---|---|
| **Runda „Utrwalenie”** na koniec sesji: nowe słowa i pomyłki wracają, aż raz zostaną przypomniane (najwyżej 3 próby). Działa na urządzeniu i nie rusza terminów. | Nauka do trafienia, a potem powtórki w kolejnych dniach: d = 1,52–4,19 wobec jednej sesji ([Rawson i in., 2018](https://doi.org/10.1037/xap0000146)). Więcej niż jedno trafienie pierwszego dnia traci znaczenie przy późniejszych powtórkach ([Vaughn i in., 2016](https://doi.org/10.3758/s13421-016-0606-y)). | mocne dla powtórek; sama runda to nasz wybór |
| **Mniej testów wyboru**: odpowiedzi do wyboru tylko przy pierwszym powrocie słowa (`SUPPORTED_REPS`), potem przypominanie. | Przypominanie z podpowiedzią g = 0,61, rozpoznawanie g = 0,29 ([Rowland, 2014](https://doi.org/10.1037/a0037559)). Druga metaanaliza wskazuje odwrotnie ([Adesope i in., 2017](https://doi.org/10.3102/0034654316689306)). | sporne |
| **Trafienie z wyboru to najwyżej „Dobrze”** (`ratingFromChoice`), nawet szybkie. | Jedną z czterech odpowiedzi da się zgadnąć. | nasz wniosek |
| **Skojarzenia** z polskim lub angielskim (`worker/src/data/links.ts`), zawsze po odpowiedzi. | Słowa podobne do znanych łatwiej wchodzą i wolniej uciekają ([de Groot i Keijzer, 2000](https://doi.org/10.1111/0023-8333.00110)). Słowa-klucze pomagają razem z przypominaniem ([Miyatsu i McDaniel, 2019](https://doi.org/10.3758/s13421-019-00936-2)), ale same szybciej się zacierają ([Wang i in., 1992](https://doi.org/10.1037/0022-0663.84.4.520)). | umiarkowane dla podobnych słów, słabe i sporne dla słów-kluczy |
| **Przeciwieństwa** (`worker/src/data/opposites.ts`): w sesji widać tylko już utrwalone i niepytane w tej sesji; dwa nowe przeciwieństwa nie wchodzą razem (`splitOpposites`). W słowniku widać je zawsze. | Nowe słowa pokrewne znaczeniem, uczone razem, dają więcej pomyłek między sobą, choć wynik testu końcowego był podobny (133 osoby; [Nakata i Suzuki, 2019](https://doi.org/10.1017/S0272263118000219)). Starsze badanie: uczą się trudniej ([Tinkham, 1997](https://doi.org/10.1191/026765897672376469)). Małe badanie (15 osób) zaleca jednak uczenie antonimów parami ([Yang, 2021](https://doi.org/10.1075/csl.20003.yan)). | sporne; moment pokazania to nasz wybór |

Czy to działa, pokazuje **„Pamięć po przerwie”** w Postępie (`GET /api/stats/delayed`): dobre
odpowiedzi po ok. 1, 7 i 30 dniach, osobno z pamięci i z wyborem. To obserwacja, nie eksperyment:
dłuższe przerwy dostają słowa lepiej znane.

Nowe skojarzenie to jeden wiersz w `links.ts`; `test/links.test.ts` pilnuje formatu. Słowo bez
dobrego skojarzenia zostaje bez niego.

### Motywacja

Wszystko liczone na bieżąco z historii nauki (`services/motivation.py`,
`GET /api/stats/motivation`) — nic nie jest zapisywane osobno, więc punkty
i odznaki nie mogą rozjechać się z tym, co się naprawdę wydarzyło.

- **Punkty i poziomy.** 10 punktów za dobrą odpowiedź, 4 za pomyłkę (wysiłek
  też się liczy — inaczej trudne słowa karałyby za to, że się ich uczysz) i 50
  za każdy dzień z wykonanym celem. Każdy poziom kosztuje o 100 punktów więcej
  od poprzedniego. Tytuły rosną od *Turista* przez *Morador* i *Tripeiro*
  (przezwisko mieszkańców Porto) do *Português de gema*.
  Poza fiszkami: 10 / 7 / 4 za zdanie na głos, do 40 za rundę gry (2 za dobrą
  odpowiedź, przemnożone przez celność) i 20 za czytankę plus 5 za odpowiedź.
- **Odznaki** w dziewięciu torach, każdy z kilkoma stopniami: słownictwo, seria
  (najdłuższa w historii), słowa utrwalone na długo (stabilność ≥ 21 dni),
  wytrwałość (liczba odpowiedzi), ukończone talie, sesje bez pomyłki (od 10 kart)
  „Na głos”, „Gry” i „Czytanie”.
- **Ekran „Dziś”** to nabrzeże Ribeira: okna kamienic dzielą się po równo na
  cel dnia i zapalają się z każdą kartą, a przy pełnym celu świeci cała ulica.
  Z poziomami przybywa na niej życia (`STREET_LIFE` w `scene/Ribeira.tsx`).
- **Cel dnia i dni z rzędu** liczą karty i trafienia w grach razem (`gameHitsSql` w
  `services/stats.ts`; pomyłka odejmuje trafienie w swojej rundzie). Dzień z samymi grami też
  podtrzymuje serię, jeśli trafień jest tyle, ile wynosi cel.
- **Podsumowanie sesji** mówi, ile punktów przyniosła, i gratuluje nowego
  poziomu albo odznaki. Pamięć „co już widziałeś” leży na urządzeniu — to tylko
  wygoda pokazania gratulacji raz; bez niej po prostu ich nie ma.

### Regaty

Tygodniowy wyścig wszystkich kont (`/regaty`, `GET /api/stats/race`, `services/race.ts`), liczony
z historii nauki jak reszta motywacji. W poniedziałek o północy w Warszawie każdy zaczyna od zera;
obok stoi suma od startu (`RACE_START`) i liczba wygranych tygodni. Inne konta widzą tylko imię
i kilometry.

- **2 km** za słowo napisane z pamięci, **1 km** za dobry wybór, **1 km** za fiszkę bez względu na
  ocenę. Fiszkę ocenia się samemu, więc nagroda za „Dobrze” psułaby terminy powtórek.
- Liczy się tylko słowo, które wraca co najmniej pół dnia po poprzedniej odpowiedzi. Nowe słowa
  i quizy nie dają kilometrów.
- **Gry: 1 km za każde 5 trafień, najwyżej 10 km dziennie** (doba w Warszawie). W każdej rundzie
  pomyłka odejmuje jedno trafienie, więc klikanie na oślep nic nie daje. Gry nie sprawdzają, czy
  słowo wraca po przerwie, a to dłuższe przerwy pomagają pamiętać później: metaanaliza 48
  eksperymentów z nauką języka (N = 3411; [Kim i Webb, 2022](https://doi.org/10.1111/lang.12479)).
  Stąd niższa stawka i sufit; same liczby 5 i 10 to nasz wybór, nie wynik badań.

Dowody są **sporne**. Grywalizacja średnio pomaga w nauce (g = 0,49; 19 badań, 1686 osób; [Sailer
i Homner, 2020](https://doi.org/10.1007/s10648-019-09498-w)), ale to wynik dla całej grywalizacji,
nie dla samych tabel wyników. W jednym badaniu (71 studentów, 16 tygodni) kurs z tabelą i odznakami
dał niższą motywację i słabszy egzamin ([Hanus i Fox,
2015](https://doi.org/10.1016/j.compedu.2014.08.019)). Zerowanie co tydzień i kilometry tylko za
powtórki po przerwie to nasz wybór, nie wynik badań. Czy pomaga, pokaże „Pamięć po przerwie”
i liczba dni z nauką: jeśli spadną, regaty trzeba zmienić albo wyłączyć.

### Gry

Pięć krótkich gier (`/gry`, `frontend/src/pages/games/`) na słowach, które uczeń
już zaczął, z przewagą świeżych i mylonych (`GET /api/games/words`):

| Gra | Na czym polega |
|---|---|
| Pary | minuta na łączenie słów ze znaczeniami |
| Łodzie | słychać słowo, trzeba złapać łódź z jego znaczeniem |
| Kafelki | układanie słowa z rozsypanych liter |
| Szybko | „zgadza się czy nie” przez 45 sekund |
| Zdania | układanie zdania przykładowego ze słów |

Przełącznik „Tylko trudne” zawęża każdą grę do słów mylonych w ostatnich 60 dniach.

Wynik nie rusza harmonogramu powtórek — presja czasu to za słaby sygnał, żeby
przesuwać terminy. Rundy zapisują się w `game_rounds` (rekordy i punkty).

### Czytanki

Dwanaście tekstów A1–A2 leży w kodzie (`worker/src/data/readings.ts`), a nowe
można poprosić ze swoich słów — pisze je model, w ramach tego samego budżetu co
reszta AI. Każde zdanie da się usłyszeć, przetłumaczyć, rozebrać na słowa
i przeczytać na głos. Na końcu są trzy pytania; ta sama czytanka daje punkty raz
dziennie (`reading_rounds`).

### Sprawdzanie wymowy

Nagranie zamienia się w telefonie na WAV 16 kHz i idzie do
`POST /api/speaking/check`, gdzie słucha go Whisper na Workers AI
(`services/pronunciation.ts`, ok. 0,0005 USD za minutę). Serwer porównuje
usłyszane słowa z oczekiwanym zdaniem i oddaje, które były zrozumiałe. Model nie
dostaje oczekiwanego zdania — inaczej dopisywałby to, czego nie było. Nagrania
nie są zapisywane. To nie jest ocena akcentu, tylko odpowiedź na pytanie „czy
ktoś by to zrozumiał”. Działa w „Powtarzaj” (`/mow/powtarzaj`), „Pytaniach
lektora” i czytankach; bez mikrofonu zostaje samoocena.

### Przypomnienia

Raz dziennie o wybranej porze, tylko gdy cel dnia nie jest zrobiony. Włącza się je na „Dziś” albo
w ustawieniach, osobno na każdym urządzeniu; na iPhonie działa to w Porto dodanym do ekranu
początkowego. Cron Workera (co kwadrans) sprawdza porę w strefie użytkownika
(`services/reminders.ts`) i wysyła web push bez żadnej biblioteki (`services/push.ts`: RFC 8291
i 8292, sprawdzone przykładem z RFC). Treść jest zaszyfrowana kluczem urządzenia. Klucz publiczny
jest w `wrangler.jsonc`, prywatny to sekret `VAPID_PRIVATE_KEY` — wymiana pary unieważnia zgody.

### Skąd się biorą słowa

Baza startowa pochodzi z `backend/app/seed/`, następne porcje z `worker/content/`: `decks.txt`
(nowe talie, każde słowo ze zdaniem) i `sentences.txt` (zdania do starszych słów).
`node scripts/build_content.mjs migrations/NNNN_nazwa.sql` układa z nich migrację, która tylko
dodaje. Test `content.test.ts` pilnuje powtórek, długości zdań i tego, czy zdanie zawiera swoje
słowo. Zastosowanej migracji się nie przebudowuje — nowa porcja to nowe pliki i nowa migracja.
Nagrania do nowych słów dogrywa w tle ten sam cron.

### Pytania lektora

Ćwiczenie mówienia w stylu metody Callana, osobne od fiszek (`/mow/pytania`). Aplikacja zadaje pytanie głosem, uczeń odpowiada na głos
pełnym zdaniem, odsłania wzorcową odpowiedź i ocenia się sam: dobrze / prawie
/ źle. Błędne można od razu powtórzyć.

Pytania powstają ze **stałych schematów** (`services/speaking.py`), tylko ze
słów, które uczeń już zaczął — bez modelu językowego, więc są przewidywalne,
poprawne po europejsku i darmowe. Polskie formy, których nie ma w słowniku
(biernik, dopełniacz po przeczeniu, miejscownik), są wpisane ręcznie w tabelach
— lepiej mniej pytań niż pytania z błędem w tłumaczeniu.

| Schemat | Przykład |
|---|---|
| É um…? | „É uma cadeira?” — „Não, não é uma cadeira. É uma mesa.” |
| Falas…? (o sobie) | „Falas português?” — „Sim, falo português.” |
| Gostas de… / Queres…? | „Gostas de beber café?” — „Não, não gosto de beber café.” |
| Tens…? | „Tens um carro?” — „Não, não tenho carro.” |
| Onde está…? | „Onde está a chave?” — „A chave está em cima da mesa.” |
| Que horas são? | „São duas horas.” / „É uma hora.” |
| Quanto é…? | „Quanto é dois mais três?” — „Dois mais três são cinco.” |

Przy pytaniach tak/nie ekran mówi, jak odpowiedzieć — uczeń ćwiczy formę, nie
wymyśla treści. Zestaw miesza schematy, żeby w dwunastu pytaniach było ich jak
najwięcej rodzajów. Pomijane są dni tygodnia, pogoda i rzeczowniki
niepoliczalne („É um arroz?” nie jest pytaniem), a czasowniki bez sensu po
„gostar de” („precisar”, „perceber”) trafiają tylko do pytań o siebie.

Samoocena nie trafia do harmonogramu fiszek: mówienie zdaniami to inna
umiejętność, a „powiedziałem dobrze” to za miękka ocena, żeby przesuwać na
niej terminy. Wynik zestawu zapisuje się w `speaking_rounds` i daje punkty
(10 za „dobrze”, 7 za „prawie”, 4 za „źle”) oraz postęp odznaki „Na głos”.
Brakujące nagrania pytań i odpowiedzi powstają od razu, zanim zestaw trafi na
ekran (`tts.speak_many`) — wszystko brzmi tym samym głosem z ustawień co fiszki.

### Wygląd

Nabrzeże Ribeira w dziennym świetle. Kolory wzięte z miasta, po jednym na zajęcie,
i trzymają się go na każdym ekranie: rzeka (nauka), ochra (gry), dachówka
(mówienie), wino (czytanie), zieleń okiennic (słowa). Tło to jasna mgiełka, nigdy
biel ani tryb ciemny. Zieleń i czerwień wyniku są osobnymi kolorami i znaczą tylko
wynik. Tokeny leżą w `frontend/src/index.css`, a klasy zajęć w `AREAS`
(`components/ui.tsx`).

Nagłówki: Corben, jak z malowanego szyldu. Wszystko, co się czyta, także
portugalskie słówka: Geist. Oba fonty są w paczce i działają bez zasięgu. Wszystkie
ilustracje to SVG w kodzie (`components/scene/`), bez zewnętrznych obrazków.

Ikona: łódź rabelo, ta sama, która pływa na „Dziś”. Po zmianie plików ikony podnieś `?v=` w
`index.html` i `vite.config.ts` — inaczej telefon weźmie starą z pamięci.

Fiszka: przed odsłonięciem cała w kolorze kierunku (rzeka pyta po portugalsku,
zieleń po polsku), po odsłonięciu kolor zostaje przy pytaniu, a pod paskiem
kafelków jest odpowiedź i przykładowe zdanie z polskim tłumaczeniem. Tłumaczenie
widać dopiero po odsłonięciu, bo wcześniej byłoby podpowiedzią.

### Na komputerze

Od szerokości 1024 px dolny pasek zakładek zamienia się w boczny panel ze
wszystkim, co aplikacja potrafi; na dole poziom z punktami i Ustawienia.
Ekrany rozkładają się szerzej: Postęp na dwie kolumny (poziom i odznaki obok
statystyk), Talie i Słownik na dwie–trzy, a Dziś stawia tydzień i poziom
obok drzwi do zajęć. Nauka, gry i mówienie zostają w jednej, wyśrodkowanej kolumnie — nic nie odciąga od pytania.

Skróty klawiszowe (podpowiedzi widać tylko na komputerze):

| Gdzie | Klawisz | Co robi |
|---|---|---|
| Fiszka | spacja | odsłania odpowiedź |
| Fiszka po odsłonięciu | 1–4 | Znów / Trudne / Dobrze / Łatwe |
| Wybór z czterech | 1–4 | wybiera odpowiedź |
| Po odpowiedzi | Enter | dalej |
| Pytania lektora | spacja lub Enter | pokazuje wzorcową odpowiedź |
| Pytania lektora | 1 / 2 / 3 | Źle / Prawie / Dobrze |
| Pytania lektora | R | odtwarza pytanie jeszcze raz |
| Łodzie | 1 / 2 / 3, R | wybór łodzi, powtórzenie słowa |
| Kafelki | litery | układa słowo; „a” trafia też w „ã” |
| Szybko | ← / → | nie / tak |

### Kolejność kart w sesji

Materiał układa się w taliach tematycznie: pory roku obok siebie, kolory obok
siebie, liczebniki po kolei. Wyłożony w tej kolejności podpowiada odpowiedź —
po „wiośnie" następne pytanie na pewno jest o inną porę roku, więc wybiera się
z czterech, zanim cokolwiek się przypomni. Powtórki mają ten sam problem o dzień
później: karty wprowadzone razem dostają prawie identyczne terminy, więc
sortowanie po terminie odtwarza tamtą kolejność.

Dlatego sesja rozsuwa sąsiadów, zanim je pokaże. Trzy rzeczy kłócą się ze sobą,
w kolejności wagi: ta sama pozycja pytana drugi raz (raz PL→PT, raz PT→PL), dwie
pozycje leżące w talii tuż obok siebie, dwie pozycje z tej samej talii. Nie
zmienia to, **które** karty wchodzą do sesji — to zostaje po stronie programu
nauki i FSRS — wyłącznie kolejność wykładania.

### Nadrabianie po przerwie

Po dwóch tygodniach przerwy zaległych powtórek potrafi być trzysta. Sesja bierze
z nich dzienną porcję, a ekran „Dziś" mówi, ile zostało i na kiedy.

Plan ma zapisany termin i punkt startu, więc **liczba dni faktycznie się
zmniejsza**. Pierwsza wersja liczyła porcję jako `zaległości / 7` i pisała „w 7
dni wrócisz na bieżąco"; nazajutrz liczyła to samo z mniejszej liczby i znowu
pisała siedem. Wczorajsza praca nie zostawiała śladu.

Termin bierze się z tempa, które użytkownik sam sobie ustawił (`daily_goal`), a
nie ze stałej w kodzie — komu wystarcza dziesięć kart dziennie, ten nie dostanie
planu po pięćdziesiąt. Dzień opuszczony lekko podnosi porcję; tydzień przerwy w
środku nadrabiania zakłada nowy plan, zamiast wystawiać rachunek za cały
opuszczony tydzień. Nic z tego nie rusza terminów w bazie — FSRS ma prawo
uważać, że te karty są na dziś, i ma rację; opóźnienie jest częścią odpowiedzi.

## Stack

| Warstwa | Technologia |
|---|---|
| Backend (produkcja) | Cloudflare Workers · TypeScript · Hono (`worker/`) |
| Baza | Cloudflare D1 (SQLite) |
| Nagrania wymowy | Cloudflare R2 (`porto-audio`) |
| Harmonogram powtórek | FSRS-6 przeniesiony 1:1 z py-fsrs 6.3.2 (`worker/src/services/fsrs.ts`) |
| Wymowa | Google Cloud Text-to-Speech (pt-PT) |
| AI | Anthropic Messages API, model z `AI_MODEL` |
| Frontend | React 18 · Vite · TypeScript · Tailwind CSS 4 · TanStack Query · Zustand |
| Hosting | Cloudflare Workers (API, `api-porto.pmakarewicz.com`) · Cloudflare Pages (frontend) |

Pierwotny backend w Pythonie (FastAPI · SQLAlchemy · PostgreSQL, katalog `backend/`)
działał na Railway do grudnia 2026. Został w repozytorium jako wzorzec: jego testy
opisują zachowanie, które Worker odtwarza, a porównanie obu na tych samych danych
dało identyczne odpowiedzi.

## Uruchomienie lokalne

Wymagania: Python 3.11+, Node.js 20+, PostgreSQL 15+.

```bash
# 1. Baza danych
createdb porto      # albo: docker run -d -p 5432:5432 -e POSTGRES_PASSWORD=porto -e POSTGRES_DB=porto postgres:16

# 2. Backend
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env          # uzupełnij JWT_SECRET, JWT_REFRESH_SECRET, INVITE_CODE
alembic upgrade head
python -m app.seed.seed       # ładuje 20 talii / 430 pozycji PT-PT
uvicorn app.main:app --reload # http://localhost:8000/docs

# 3. Frontend
cd ../frontend
npm install
cp .env.example .env
npm run dev                   # http://localhost:5173
```

> **Uwaga o adresach.** Token odświeżający jest ciasteczkiem `httpOnly`, więc frontend i API
> muszą być na tym samym hoście (`localhost` z `localhost`, `127.0.0.1` z `127.0.0.1`).
> Mieszanie jednego z drugim sprawia, że przeglądarka uzna je za różne witryny i nie zapisze
> ciasteczka — sesja nie przeżyje odświeżenia strony.

## Testy

```bash
cd backend && .venv/bin/python -m pytest tests/ -q     # 142 testy
cd frontend && npm run typecheck && npm run build
```

Testy backendu tworzą i kasują bazę `porto_test` obok bazy deweloperskiej. Adres bazy dla
testów można nadpisać zmienną `TEST_DATABASE_URL`.

## Struktura

```
backend/
  app/
    models/      # ORM: users, items, decks, user_item_state, reviews, …
    routers/     # auth, content (items/decks/settings), study, quizzes, audio, ai
    services/
      scheduler.py     # opakowanie FSRS — jedyne miejsce, które zna bibliotekę
      task_builder.py  # dobór kart, przeplot nowych, wybór trybu, dystraktory
      grader.py        # ocena odpowiedzi pisanych: dobrze / prawie / źle
      tts.py           # synteza mowy — jedyne miejsce, które zna Google
      ai.py            # model językowy — jedyne miejsce, które zna Anthropic
      lexicon.py       # wspólne reguły dopisywania do słownika (rodzajnik, talia)
      importer.py      # parser CSV: wybaczający format, raport z numerami wierszy
      stats.py         # dzienne agregaty i streak w strefie użytkownika
      motivation.py    # punkty, poziomy, odznaki, najbliższy cel — z historii
    seed/        # 20 talii PT-PT w JSON + idempotentny loader
  scripts/       # synthesize_all.py — nagrywa całą bazę, wznawialnie
  alembic/       # migracje
  tests/
frontend/
  src/
    api/         # klient HTTP z cichym odświeżaniem tokenu
    components/  # TaskRenderer + tryby ćwiczeń, layout, elementy UI
    pages/       # Dziś, Nauka, Podsumowanie, Słownik, Dodawanie, Talie, Quizy, Postęp, Ustawienia
    store/       # auth (kontekst) + sesja nauki (Zustand + localStorage)
docs/
```

## Wdrożenie

**API — Cloudflare Workers** (`worker/`, Worker `porto-api`, domena
`api-porto.pmakarewicz.com`). Wdrożenie ręczne:

```bash
cd worker
npm install
npm run deploy          # migracje D1 na zdalnej bazie + wrangler deploy
```

Z sesji Claude Code: `CLOUDFLARE_API_TOKEN=proxy-injected CLOUDFLARE_ACCOUNT_ID=… npm run deploy`.

Sekrety (`npx wrangler secret put NAZWA`), nigdy w repo: `JWT_SECRET`,
`JWT_REFRESH_SECRET`, `PASSWORD_PEPPER`, `INVITE_CODE`, `GOOGLE_TTS_API_KEY`,
`ANTHROPIC_API_KEY`. Zmienne jawne są w `worker/wrangler.jsonc`.

Po wdrożeniu `GET /api/health` zwraca `{"status":"ok","db":true,"runtime":"cloudflare-workers"}`.

Lokalnie: `cd worker && npm run dev` (lokalne D1 i R2, port 8787), sekrety w
`worker/.dev.vars`. Typ `Env` generuje `npm run types` (`wrangler types`) z
`wrangler.jsonc`. Testy: `npm run check` (aktualność typów + TypeScript) i
`npm test` (zgodność FSRS z py-fsrs). Worker ma włączone Workers Logs, Traces
i Smart Placement.

**Hasła.** Worker trzyma hasła jako PBKDF2-SHA256 (100 tys. iteracji) z „pieprzem”
z sekretów. Konta przeniesione z dawnego backendu mają skróty argon2id — Worker
sprawdza je przy logowaniu (`worker/src/services/argon2.ts`, wymaga płatnego planu
Workers: ~64 MB pamięci na jedno sprawdzenie) i od razu zapisuje hasło na nowo jako
PBKDF2. Dla użytkownika nic się nie zmienia.

**Zapomniane hasło.** Właściciel wystawia jednorazowy link `https://porto.pmakarewicz.com/haslo#<kod>`:
losowy kod (32 bajty), a w bazie wiersz w `password_links` z jego skrótem SHA-256, kontem i terminem
ważności (`services/passwordLinks.ts`). Kod zna tylko osoba z linkiem; po użyciu gaśnie razem
z innymi linkami tego konta.

**Frontend — Cloudflare Pages.** Root directory `frontend`, build `npm run build`, output `dist`,
zmienna `VITE_API_URL=https://api-porto.pmakarewicz.com`. Trasy aplikacji Pages
kieruje do `index.html` samo; `public/assets/404.html` pilnuje, żeby brakujący plik z builda dostał
prawdziwe 404, a nie stronę udającą kod. Nie dodawaj `404.html` w katalogu głównym — wyłączyłby to.

Nowa wersja wchodzi sama: service worker przejmuje stery od razu po pobraniu, a otwarte karty
odświeżają się przy najbliższej okazji, która niczego nie przerwie (`src/api/update.ts`,
`public/sw-refresh.js`). Wcześniej czekała na zamknięcie wszystkich kart, więc na komputerze stara
wersja potrafiła zostać na stałe.

> Vite wkleja `VITE_API_URL` **w czasie builda**. Zmiana tej zmiennej wymaga ponownego
> uruchomienia deploya — inaczej w plikach zostanie stary adres.

**Przeprowadzka z Railway** (zrobiona w grudniu 2026) szła skryptami z
`worker/scripts/`: `export_postgres.py` albo `pull_railway.mjs` (zrzut tabel i nagrań)
i `import_d1.mjs` (wgranie do D1/R2 przez trasy `/api/admin/*`, aktywne tylko z
sekretem `ADMIN_IMPORT_KEY`, który po przeprowadzce został usunięty).

## Wymowa

Nagrania powstają **raz**, skryptem, a nie przy każdym odtworzeniu. Cała baza to około
900 klipów i niecałe 8 tysięcy znaków — mieści się w darmowym miesięcznym limicie Google
z ponadstukrotnym zapasem.

```bash
# 1. Klucz: konsola Google Cloud → włącz „Cloud Text-to-Speech API"
#    → API i usługi → Dane logowania → Utwórz klucz API
#    → cd worker && npx wrangler secret put GOOGLE_TTS_API_KEY
```

Nagrania leżą w R2 (`porto-audio`, klucz `audio/<sha256>.mp3`), a w D1 tylko ich metadane.

Konsola nie jest potrzebna: **Ustawienia → Wymowa** pokazują, ile nagrań istnieje
dla wybranego głosu, i mają przycisk, który dogrywa brakujące. To ważne, bo nagrania są
kluczowane nazwą głosu — zmiana głosu nie przerabia istniejących, tylko odsyła aplikację po
zbiór, którego jeszcze nie ma. Zanim ten licznik powstał, wyglądało to jak „zmiana głosu nic
nie dała": aplikacja po cichu schodziła na syntetyczny głos wbudowany w telefon.

Każdy głos da się tam też przesłuchać na jednym zdaniu przed wyborem. Warto — nazwa nic nie
mówi, a różnica między głosem podstawowym a naturalnym słychać od pierwszego słowa.

Nagrania trzymane są w tabeli `audio_assets` w bazie, nie w osobnym magazynie plików: przy tej
skali (~10 MB) osobne konto i klucze do S3 kosztowałyby więcej pracy, niż dają korzyści, a tak
wszystko wchodzi do jednej kopii zapasowej. Adres nagrania jest skrótem jego treści, więc
`/api/audio/<hash>.mp3` jest wieczne i cache'owane na rok — również przez service workera, co
daje działającą wymowę offline.

## AI

Funkcje AI — generowanie zestawów, rozbiór zwrotu na słowa, „dlaczego źle?", ocena tłumaczenia,
dogenerowanie zdań przykładowych — chodzą na Anthropic Messages API przez oficjalny SDK. Bez zmiennej
`ANTHROPIC_API_KEY` po prostu ich nie ma: ekran generowania mówi, że jest wyłączony, przycisk
„dlaczego źle?" się nie pokazuje, a tryb „przetłumacz zdanie" znika z sesji. Reszta aplikacji
działa bez zmian.

Trzy zabezpieczenia przed rachunkiem:

- **Księga.** Każde wywołanie, także nieudane, zostawia wiersz w `ai_generation_jobs` z liczbą
  tokenów i kosztem. Zużycie w bieżącym miesiącu widać w `/ustawienia`.
- **Twardy limit.** Po przekroczeniu `AI_MONTHLY_BUDGET_USD` (domyślnie 5 USD) funkcje AI
  zwracają `429` z komunikatem po polsku, zamiast wydawać dalej.
- **Pamięć podręczna.** Ta sama pomyłka wyjaśniana jest raz; to samo tłumaczenie oceniane raz;
  ten sam zwrot rozbierany raz. Klucz to skrót treści pytania, więc powtórka jest darmowa i
  natychmiastowa.

### Rozbiór zwrotu na słowa

Zwrot uczy się szybciej niż pojedyncze słowo, ale zostawia pytanie, którego przy słowie nie
było: *co tu właściwie robi każdy wyraz*. „Quanto custa?" wchodzi do głowy jako jeden dźwięk i
tak zostaje — dopóki nie widać, że „custa" to forma „custar" i wróci w „quanto custam?".

Dlatego przy ocenie i w słowniku każde słowo zwrotu da się stuknąć. Odkąd Porto uczy samych
słów, chmurka pracuje na zdaniach przykładowych (ćwiczenie „luka w zdaniu”) i na jednostkach
słownika z kilku wyrazów, jak „casa de banho”. Chmurka podaje znaczenie
w tym konkretnym zdaniu, formę podstawową (przy czasowniku — bezokolicznik), opis formy
i dosłowne tłumaczenie całości.

Dwie rzeczy trzymają koszt w ryzach. Po pierwsze, **jedno wywołanie opisuje cały zwrot**:
stuknięcie w pierwsze słowo opłaca wszystkie następne, a wynik zostaje w `ai_cache` na stałe —
kluczowany treścią zwrotu, więc ten sam zwrot pod inną pozycją jest już opisany. Po drugie,
pole `text` nie jest dowolne: serwer sprawdza, że napis należy do wskazanej pozycji, bo inaczej
byłoby to darmowe wejście do płatnego modelu.

Odpowiedź modelu przechodzi jeszcze jedno sito. Lista słów musi zgadzać się co do joty z tym,
co wysłał serwer — inaczej wraca do poprawki, a nie na ekran. Chmurka podpisuje się pod
konkretnym słowem i opis podstawiony pod cudze byłby gorszy niż jego brak.

Nad tym wszystkim stoi zasada, której pilnują testy: **żadna treść z modelu nie trafia do
słownika bez akceptacji człowieka**. Wygenerowany zestaw czeka w zadaniu, aż ktoś odznaczy to,
czego nie chce, poprawi to, co chce inaczej, i kliknie „zatwierdź zaznaczone". Dopiero wtedy
powstają pozycje (`source=ai`), nowa talia i nagrania wymowy.

Prompt systemowy wymienia zakazane brazylizmy parami — „NIE ônibus / TAK autocarro" — bo
polecenie „pisz po europejsku" model traktuje jak sugestię, a konkretną listę jak regułę.

## Kopia zapasowa

`Ustawienia → Kopia zapasowa` pobiera cały słownik jako CSV albo JSON. CSV wychodzi w tym
samym formacie, który przyjmuje import, więc plik stąd wraca tam bez żadnej obróbki — to jest
realna kopia, nie raport do oglądania. JSON dokłada zdania przykładowe i przypisanie do talii.

Historia powtórek i harmonogram FSRS zostają w bazie D1; Cloudflare trzyma jej historię
zmian (Time Travel) i pozwala cofnąć bazę do wybranej chwili. Sam eksport odtwarza
materiał, nie postęp.

## CI

`.github/workflows/ci.yml` przy każdym pushu i pull requeście sprawdza:
testy backendu na prawdziwym Postgresie, zgodność migracji z modelami (`alembic check`),
załadowanie bazy startowej wraz z jej idempotencją, oraz typy i build frontendu.
