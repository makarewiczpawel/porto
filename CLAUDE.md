# Porto — wskazówki dla Claude

Aplikacja do nauki portugalskiego europejskiego. Właściciel pisze po polsku i nie jest
programistą — odpowiadaj po polsku, prostym językiem, w formie bezosobowej.

## Cloudflare

API działa na Cloudflare Workers (`worker/`, D1 + R2), frontend na Cloudflare Pages.
Przy każdej pracy dotykającej Cloudflare **najpierw załaduj właściwy skill z wtyczki
`cloudflare`** i trzymaj się go, zamiast pisać z pamięci:

- `cloudflare:workers-best-practices` — każda zmiana i przegląd kodu w `worker/`
- `cloudflare:wrangler` — polecenia wrangler (deploy, d1, r2, secret, types)
- `cloudflare:workers-development` — uruchamianie lokalne i debugowanie
- `cloudflare:cloudflare` — wybór produktu Cloudflare do nowej potrzeby
- `cloudflare:web-perf` — wydajność frontendu

Zasady z przeglądu, których się trzymamy:

- typ `Env` generuje `npm run types` (`wrangler types`) — nie pisz go ręcznie;
  `npm run check` sprawdza, czy typy są aktualne
- sekrety tylko przez `wrangler secret put`, lista w `secrets.required` w `wrangler.jsonc`
- logi w JSON (`src/log.ts`), sekrety porównywane w stałym czasie (`secretEquals`)
- praca po odpowiedzi tylko przez `c.executionCtx.waitUntil(...)`
- konto ma płatny plan Workers (30 s CPU, 1000 zapytań D1 i 10 000 wywołań
  zewnętrznych na żądanie), ale zapisy i tak zbieraj w `db.batch`, a tam, gdzie
  wystarczy zapytanie SQL, nie wczytuj całego słownika — szybciej i taniej

Wdrożenie Workera z sesji Claude Code:
`cd worker && CLOUDFLARE_API_TOKEN=proxy-injected CLOUDFLARE_ACCOUNT_ID=… npm run deploy`.

## Praca z repozytorium

- `backend/` to dawny backend w Pythonie (FastAPI) — wzorzec zachowania; jego testy
  (`pytest`) nadal przechodzą. Nowe funkcje API dodawaj w `worker/`.
- Frontend: `frontend/` (React + Vite), `npm run build` musi przechodzić.

## Wygląd

- Właściciel chce aplikacji kolorowej i ładnej, z jasnym (nie białym) tłem; portugalskie
  słówka zawsze czytelnym krojem (Geist). Opis stylu: README, „Wygląd”.
- Każde zajęcie ma swój kolor (`AREAS` w `components/ui.tsx`) — nie mieszaj ich.
- Ilustracje rysujemy jako SVG w `components/scene/`. Zmiany wyglądu sprawdzaj na
  zrzutach: telefon 390 px i komputer 1280 px.
