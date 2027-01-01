/**
 * Regaty: tygodniowy wyścig osób, które mają konto w Porto.
 *
 * Kilometry liczą się z historii nauki, nic nie jest zapisywane osobno. Płynie
 * tylko to, co wróciło po przerwie (MIN_GAP_DAYS) — dlatego nie da się wygrać,
 * przeklikując nowe słowa albo te same karty w kółko.
 * Gry też niosą, ale wolniej i do dziennego sufitu, żeby minuta klikania nie była
 * warta więcej niż powtórki.
 */
import type { CurrentUser } from '../env';
import { all, first, iso } from '../db';
import { addDays, daysBetween, localDay, localMidnight } from '../time';

/** Jeden wspólny zegar, żeby tydzień kończył się wszystkim w tej samej chwili. */
const ZONE = 'Europe/Warsaw';
/** Poniedziałek, od którego wszyscy startują z zera — starsza nauka się nie liczy. */
export const RACE_START = '2026-12-28';
const MIN_GAP_DAYS = 0.5;
/** Gry: kilometr za tyle trafień (po odjęciu pomyłek w rundzie)… */
export const GAME_HITS_PER_KM = 5;
/** …i najwyżej tyle kilometrów dziennie. */
export const GAME_KM_MAX = 10;
/** Napisane z pamięci i sprawdzone przez aplikację. */
const WRITTEN = "'typing', 'cloze', 'translate_ai', 'word_bank'";

/** Poniedziałek tygodnia, w którym leży dany dzień. */
export const weekStart = (day: string) => addDays(day, -((((daysBetween(RACE_START, day) % 7) + 7) % 7)));

export interface RaceRow {
  user_id: string;
  /** Początek godziny UTC: '2027-01-01T15'. */
  hour: string;
  km: number;
}

export function standings(people: { id: string; name: string }[], rows: RaceRow[], me: string, now: number) {
  const thisWeek = weekStart(localDay(now, ZONE));
  const weeks = new Map<string, Map<string, number>>();
  for (const row of rows) {
    const week = weekStart(localDay(Date.parse(`${row.hour}:00:00Z`), ZONE));
    const table = weeks.get(week) ?? new Map<string, number>();
    table.set(row.user_id, (table.get(row.user_id) ?? 0) + Number(row.km));
    weeks.set(week, table);
  }
  // Tydzień wygrywa się tylko z kimś: samotny rejs nie daje zwycięstwa, remis daje je obu stronom.
  const won = (id: string) =>
    [...weeks].filter(([week, table]) => {
      const sailed = [...table.values()].filter((km) => km > 0);
      return week < thisWeek && sailed.length > 1 && table.get(id) === Math.max(...sailed);
    }).length;
  return {
    started: RACE_START,
    week_start: thisWeek,
    days_left: 7 - daysBetween(thisWeek, localDay(now, ZONE)),
    riders: people.map(({ id, name }) => ({
      name,
      me: id === me,
      week: weeks.get(thisWeek)?.get(id) ?? 0,
      total: [...weeks.values()].reduce((sum, table) => sum + (table.get(id) ?? 0), 0),
      wins: won(id),
    })),
  };
}

/**
 * Kilometry: 2 za słowo napisane z pamięci, 1 za wybrane z podanych odpowiedzi.
 * Fiszkę ocenia się samemu, więc daje 1 niezależnie od oceny — inaczej
 * opłacałoby się klikać „Dobrze” na wyrost i psuć sobie terminy powtórek.
 */
export const RACE_SQL = `
  SELECT user_id, substr(reviewed_at, 1, 13) AS hour,
         sum(CASE WHEN mode = 'flashcard' THEN 1
                  WHEN is_correct = 0 THEN 0
                  WHEN mode IN (${WRITTEN}) THEN 2
                  ELSE 1 END) AS km
    FROM (SELECT r.user_id, r.mode, r.is_correct, r.reviewed_at,
                 julianday(r.reviewed_at) - julianday(lag(r.reviewed_at) OVER (
                   PARTITION BY r.user_id, r.item_id, r.direction ORDER BY r.reviewed_at, r.id)) AS gap
            FROM reviews r JOIN items i ON i.id = r.item_id
           WHERE i.type = 'word')
   WHERE reviewed_at >= ? AND gap >= ${MIN_GAP_DAYS}
   GROUP BY 1, 2`;

/** Trafienia z gier zebrane w godziny, jak w RACE_SQL. */
export const GAME_HITS_SQL = `
  SELECT user_id, substr(created_at, 1, 13) AS hour, sum(max(correct - wrong, 0)) AS hits
    FROM game_rounds WHERE created_at >= ? GROUP BY 1, 2`;

export const gameKm = (hits: number) => Math.min(Math.floor(hits / GAME_HITS_PER_KM), GAME_KM_MAX);

/** Kilometry z gier: trafienia sumują się przez dobę w Warszawie, dopiero potem działa sufit. */
export function gameRows(rows: { user_id: string; hour: string; hits: number }[]): RaceRow[] {
  const days = new Map<string, { user_id: string; hour: string; hits: number }>();
  for (const row of rows) {
    const key = `${row.user_id} ${localDay(Date.parse(`${row.hour}:00:00Z`), ZONE)}`;
    const day = days.get(key);
    if (day) day.hits += Number(row.hits);
    else days.set(key, { ...row, hits: Number(row.hits) });
  }
  return [...days.values()].map(({ user_id, hour, hits }) => ({ user_id, hour, km: gameKm(hits) }));
}

/** Co dała regatom runda z tyloma trafieniami, zapisana przed chwilą. */
export async function roundKm(db: D1Database, userId: string, hits: number, now: number) {
  const row = await first<{ hits: number | null }>(
    db,
    'SELECT sum(max(correct - wrong, 0)) AS hits FROM game_rounds WHERE user_id = ? AND created_at >= ?',
    userId,
    iso(localMidnight(localDay(now, ZONE), ZONE)),
  );
  const total = Number(row?.hits ?? 0);
  return { gained: gameKm(total) - gameKm(Math.max(total - hits, 0)), today: gameKm(total), max: GAME_KM_MAX };
}

export async function race(db: D1Database, user: CurrentUser, now: number) {
  const since = iso(localMidnight(RACE_START, ZONE));
  const [people, rows, games] = await Promise.all([
    all<{ id: string; name: string }>(db, 'SELECT id, display_name AS name FROM users ORDER BY created_at'),
    all<RaceRow>(db, RACE_SQL, since),
    all<{ user_id: string; hour: string; hits: number }>(db, GAME_HITS_SQL, since),
  ]);
  return standings(people, [...rows, ...gameRows(games)], user.id, now);
}
