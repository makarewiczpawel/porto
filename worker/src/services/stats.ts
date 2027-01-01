/** Dzienne podsumowania, seria i statystyki — jak app/services/stats.py. */
import type { CurrentUser } from '../env';
import { all, bool, first, iso } from '../db';
import { addDays, localDay as zoneDay, localMidnight, safeZone } from '../time';
import { pyRound } from './fsrs';

export const userZone = (user: Pick<CurrentUser, 'timezone'>) => safeZone(user.timezone);
export const localDay = (user: Pick<CurrentUser, 'timezone'>, ms: number) => zoneDay(ms, userZone(user));

export interface DailyStat {
  user_id: string;
  date: string;
  reviews_count: number;
  new_count: number;
  correct_count: number;
  time_spent_s: number;
  goal_met: boolean;
  /** Trafienia z gier; liczone z `game_rounds`, nie ma ich w tabeli. */
  game_hits: number;
}
const statFromRow = (row: any) => ({ ...row, goal_met: bool(row.goal_met) });

/**
 * Trafienia z gier danego dnia, pomniejszone o pomyłki w tej samej rundzie —
 * klikanie na oślep nie przybliża do celu. Argumenty to gotowe wyrażenia SQL.
 */
export const gameHitsSql = (userId: string, date: string) =>
  `coalesce((SELECT sum(max(g.correct - g.wrong, 0)) FROM game_rounds g WHERE g.user_id = ${userId} AND g.date = ${date}), 0)`;

/** Ile z celu dnia jest zrobione: karty i trafienia w grach razem. */
export const doneOn = (day: Pick<DailyStat, 'reviews_count' | 'game_hits'> | null | undefined) =>
  day ? day.reviews_count + day.game_hits : 0;

/**
 * Dopisuje aktywność do dnia jednym poleceniem (upsert). Cel dnia liczy karty
 * i gry, więc po rundzie gry wystarczy wywołać je z pustymi liczbami.
 */
export function recordActivityStmt(
  db: D1Database,
  user: CurrentUser,
  ms: number,
  counts: { reviews?: number; newCards?: number; correct?: number; seconds?: number },
): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO daily_stats (user_id, date, reviews_count, new_count, correct_count, time_spent_s, goal_met)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, CASE WHEN ?3 + ${gameHitsSql('?1', '?2')} >= ?7 THEN 1 ELSE 0 END)
       ON CONFLICT (user_id, date) DO UPDATE SET
         reviews_count = reviews_count + excluded.reviews_count,
         new_count = new_count + excluded.new_count,
         correct_count = correct_count + excluded.correct_count,
         time_spent_s = time_spent_s + excluded.time_spent_s,
         goal_met = CASE WHEN reviews_count + excluded.reviews_count + ${gameHitsSql('?1', '?2')} >= ?7 THEN 1 ELSE 0 END`,
    )
    .bind(
      user.id,
      localDay(user, ms),
      counts.reviews ?? 0,
      counts.newCards ?? 0,
      counts.correct ?? 0,
      counts.seconds ?? 0,
      user.settings.daily_goal,
    );
}

export async function goalDays(db: D1Database, userId: string): Promise<Set<string>> {
  const rows = await all<{ date: string }>(db, 'SELECT date FROM daily_stats WHERE user_id = ? AND goal_met = 1', userId);
  return new Set(rows.map((r) => r.date));
}

export function streakFrom(days: Set<string>, today: string): number {
  if (!days.size) return 0;
  let cursor = days.has(today) ? today : addDays(today, -1);
  let count = 0;
  while (days.has(cursor)) {
    count += 1;
    cursor = addDays(cursor, -1);
  }
  return count;
}

export async function streak(db: D1Database, user: CurrentUser, today: string): Promise<number> {
  return streakFrom(await goalDays(db, user.id), today);
}

export async function todayStat(db: D1Database, user: CurrentUser, ms: number): Promise<DailyStat | null> {
  const row = await first(
    db,
    `SELECT d.*, ${gameHitsSql('d.user_id', 'd.date')} AS game_hits FROM daily_stats d WHERE d.user_id = ? AND d.date = ?`,
    user.id,
    localDay(user, ms),
  );
  return row ? (statFromRow(row) as DailyStat) : null;
}

export async function heatmap(db: D1Database, user: CurrentUser, today: string, days = 182) {
  const firstRow = await first<{ d: string | null }>(db, 'SELECT min(date) AS d FROM daily_stats WHERE user_id = ?', user.id);
  if (!firstRow?.d) return [];
  const floor = addDays(today, -(days - 1));
  const start = floor > firstRow.d ? floor : firstRow.d;
  const rows = new Map<string, Omit<DailyStat, 'game_hits'>>(
    (await all(db, 'SELECT * FROM daily_stats WHERE user_id = ? AND date >= ?', user.id, start)).map((r: any) => [r.date, statFromRow(r)]),
  );
  const out = [];
  for (let day = start; day <= today; day = addDays(day, 1)) {
    const stat = rows.get(day);
    out.push({
      date: day,
      reviews: stat?.reviews_count ?? 0,
      new: stat?.new_count ?? 0,
      correct: stat?.correct_count ?? 0,
      seconds: stat?.time_spent_s ?? 0,
      goal_met: stat ? stat.goal_met : false,
    });
  }
  return out;
}

export async function forecast(db: D1Database, user: CurrentUser, now: number, days = 14) {
  const zone = userZone(user);
  const today = zoneDay(now, zone);
  const horizonEnd = iso(localMidnight(addDays(today, days), zone));
  const rows = await all<{ due: string }>(
    db,
    `SELECT s.due FROM user_item_state s JOIN items i ON i.id = s.item_id
      WHERE s.user_id = ? AND s.suspended = 0 AND i.type = 'word' AND s.due < ?`,
    user.id,
    horizonEnd,
  );
  const counts = new Map<string, number>();
  for (const { due } of rows) {
    let day = zoneDay(Date.parse(due), zone);
    if (day < today) day = today;
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  return Array.from({ length: days }, (_, offset) => {
    const day = addDays(today, offset);
    return { date: day, due: counts.get(day) ?? 0 };
  });
}

/** Python: round(x, 1) — także „do parzystej” przy remisach. */
export const round1 = (x: number) => pyRound(x * 10) / 10;

export async function retention(db: D1Database, user: CurrentUser, now: number, days = 30): Promise<number | null> {
  const row = await first<{ total: number; correct: number }>(
    db,
    `SELECT count(*) AS total, coalesce(sum(is_correct), 0) AS correct FROM reviews
      WHERE user_id = ? AND reviewed_at >= ? AND mode != 'flashcard'`,
    user.id,
    iso(now - days * 86_400_000),
  );
  if (!row?.total) return null;
  return round1((row.correct / row.total) * 100);
}

export const DELAYS = [
  { key: 'day', from: 0.5, to: 2.5 },
  { key: 'week', from: 5, to: 11 },
  { key: 'month', from: 21, to: 46 },
] as const;
/** Formy, w których odpowiedź trzeba przypomnieć, a nie wybrać. */
const RECALL_MODES = "'flashcard', 'typing', 'cloze'";

/**
 * Ile zostaje w głowie po około dniu, tygodniu i miesiącu przerwy.
 *
 * Liczone z historii: przerwa to czas od poprzedniej odpowiedzi na tę samą kartę,
 * więc pierwszy kontakt ze słowem nie wchodzi. Osobno przypominanie i wybór, bo
 * z czterech odpowiedzi co czwartą da się trafić na ślepo.
 */
export async function delayedRecall(db: D1Database, user: CurrentUser) {
  const buckets = DELAYS.map((d) => `WHEN gap >= ${d.from} AND gap < ${d.to} THEN '${d.key}'`).join(' ');
  const rows = await all<{ delay: string | null; recall: number; n: number; ok: number }>(
    db,
    `SELECT CASE ${buckets} END AS delay, recall, count(*) AS n, sum(is_correct) AS ok
       FROM (SELECT r.is_correct, r.mode IN (${RECALL_MODES}) AS recall,
                    julianday(r.reviewed_at) - julianday(lag(r.reviewed_at) OVER (PARTITION BY r.item_id, r.direction ORDER BY r.reviewed_at, r.id)) AS gap
               FROM reviews r JOIN items i ON i.id = r.item_id
              WHERE r.user_id = ? AND i.type = 'word')
      GROUP BY 1, 2`,
    user.id,
  );
  const pick = (key: string, recall: number) => {
    const row = rows.find((r) => r.delay === key && Number(r.recall) === recall);
    const total = Number(row?.n ?? 0);
    return { total, percent: total ? Math.round((Number(row!.ok) / total) * 100) : null };
  };
  return DELAYS.map(({ key }) => ({ delay: key, recall: pick(key, 1), choice: pick(key, 0) }));
}

export async function hardest(db: D1Database, user: CurrentUser, limit = 10, minReviews = 3) {
  const rows = await all<any>(
    db,
    `SELECT i.id, i.pt, i.article, i.pl, count(r.id) AS attempts,
            sum(CASE WHEN r.is_correct = 0 THEN 1 ELSE 0 END) AS misses, max(r.reviewed_at) AS last_seen
       FROM items i JOIN reviews r ON r.item_id = i.id
      WHERE r.user_id = ? AND r.mode != 'flashcard' AND i.type = 'word'
      GROUP BY i.id
     HAVING count(r.id) >= ? AND sum(CASE WHEN r.is_correct = 0 THEN 1 ELSE 0 END) > 0
      ORDER BY (misses * 1.0 / attempts) DESC, misses DESC
      LIMIT ?`,
    user.id,
    minReviews,
    limit,
  );
  if (!rows.length) return [];
  const states = await all<any>(
    db,
    'SELECT item_id, lapses, suspended FROM user_item_state WHERE user_id = ? AND item_id IN (SELECT value FROM json_each(?))',
    user.id,
    JSON.stringify(rows.map((r) => r.id)),
  );
  return rows.map((row) => {
    const related = states.filter((s) => s.item_id === row.id);
    const attempts = Number(row.attempts);
    const misses = Number(row.misses);
    return {
      item_id: row.id,
      pt: row.article ? `${row.article} ${row.pt}` : row.pt,
      pl: row.pl,
      attempts,
      misses,
      accuracy: pyRound(((attempts - misses) / attempts) * 100),
      lapses: related.length ? Math.max(...related.map((s) => s.lapses)) : 0,
      leech: related.some((s) => s.lapses >= 6),
      suspended: related.some((s) => bool(s.suspended)),
      last_seen: row.last_seen ?? null,
    };
  });
}
