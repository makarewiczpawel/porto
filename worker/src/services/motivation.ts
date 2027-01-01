/** Punkty, poziomy, odznaki i najbliższy cel — jak app/services/motivation.py. */
import type { CurrentUser } from '../env';
import { all, bool, first } from '../db';
import { addDays } from '../time';
import { MIN_DECK_WORDS } from './taskBuilder';
import * as stats from './stats';
import { pyRound } from './fsrs';

export const XP_CORRECT = 10;
export const XP_WRONG = 4;
export const XP_GOAL_DAY = 50;
const XP_SPOKEN_GOOD = 10;
const XP_SPOKEN_ALMOST = 7;
const XP_SPOKEN_BAD = 4;
const XP_GAME_CORRECT = 2;
/** Gra trwa minutę — bez sufitu dałaby więcej punktów niż nauka. */
const XP_GAME_MAX = 40;
const XP_READING = 20;
const XP_READING_ANSWER = 5;
const MASTERED_STABILITY_DAYS = 21;
const PERFECT_SESSION_MIN = 10;

const TITLES: [number, string, string][] = [
  [1, 'Turista', 'Pierwsze dni w Portugalii'],
  [3, 'Visitante', 'Coraz więcej rozumiesz'],
  [5, 'Estudante', 'Nauka na poważnie'],
  [8, 'Morador', 'Tu już się mieszka'],
  [12, 'Vizinho', 'Sąsiedzi mówią ci „bom dia”'],
  [16, 'Tripeiro', 'Porto to twoje miasto'],
  [21, 'Português de gema', 'Stąd, z krwi i kości'],
];

export const levelFloor = (level: number) => 50 * level * (level - 1);
export function levelFor(xp: number) {
  let level = 1;
  while (levelFloor(level + 1) <= xp) level += 1;
  return level;
}
function titleFor(level: number): [string, string] {
  let current = TITLES[0];
  for (const entry of TITLES) if (level >= entry[0]) current = entry;
  return [current[1], current[2]];
}

interface StatLike {
  reviews_count: number;
  correct_count: number;
  goal_met: boolean;
}
export const xpOf = (s: StatLike) =>
  s.correct_count * XP_CORRECT + Math.max(s.reviews_count - s.correct_count, 0) * XP_WRONG + (s.goal_met ? XP_GOAL_DAY : 0);
export const speakingXp = (good: number, almost: number, bad: number) =>
  good * XP_SPOKEN_GOOD + almost * XP_SPOKEN_ALMOST + bad * XP_SPOKEN_BAD;
/** Celność skaluje punkty, żeby klikanie na oślep się nie opłacało. */
export function gameXp(correct: number, wrong: number): number {
  if (correct === 0) return 0;
  return Math.max(Math.round(Math.min(correct * XP_GAME_CORRECT, XP_GAME_MAX) * (correct / (correct + wrong))), 1);
}
export const readingXp = (correct: number) => XP_READING + correct * XP_READING_ANSWER;
export const sessionXp = (completed: number, correct: number, goalReachedNow: boolean) =>
  correct * XP_CORRECT + Math.max(completed - correct, 0) * XP_WRONG + (goalReachedNow ? XP_GOAL_DAY : 0);

export function longestRun(days: Set<string>): number {
  let best = 0;
  for (const day of days) {
    if (days.has(addDays(day, -1))) continue;
    let run = 1;
    while (days.has(addDays(day, run))) run += 1;
    best = Math.max(best, run);
  }
  return best;
}

interface Track {
  id: string;
  name: string;
  unit: string;
  tiers: number[];
  names: string[];
}
const TRACKS: Track[] = [
  { id: 'words', name: 'Słownictwo', unit: 'słów', tiers: [10, 50, 100, 250, 500, 1000],
    names: ['Pierwsze słowa', 'Pół setki', 'Setka', 'Ćwierć tysiąca', 'Pięćset słów', 'Tysiąc słów'] },
  { id: 'streak', name: 'Seria', unit: 'dni z rzędu', tiers: [3, 7, 14, 30, 100],
    names: ['Trzy dni', 'Cały tydzień', 'Dwa tygodnie', 'Miesiąc', 'Sto dni'] },
  { id: 'mastered', name: 'Na zawsze', unit: 'słów opanowanych', tiers: [10, 50, 150, 400],
    names: ['Mocne podstawy', 'Pamięć długa', 'Skarbiec', 'Encyklopedia'] },
  { id: 'answers', name: 'Wytrwałość', unit: 'odpowiedzi', tiers: [100, 500, 1000, 5000, 10000],
    names: ['Rozgrzewka', 'Na rozpędzie', 'Tysiąc odpowiedzi', 'Maraton', 'Dziesięć tysięcy'] },
  { id: 'decks', name: 'Talie', unit: 'ukończonych talii', tiers: [1, 3, 5, 10, 20],
    names: ['Pierwsza talia', 'Trzy talie', 'Pięć talii', 'Dziesięć talii', 'Wszystko'] },
  { id: 'perfect', name: 'Bez pomyłki', unit: 'sesji bez błędu', tiers: [1, 5, 20, 50],
    names: ['Czysta karta', 'Pewna ręka', 'Precyzja', 'Mistrz'] },
  { id: 'speaking', name: 'Na głos', unit: 'zdań powiedzianych na głos', tiers: [25, 100, 300, 1000, 3000],
    names: ['Pierwsze zdania', 'Setka na głos', 'Rozgadanie', 'Tysiąc zdań', 'Trzy tysiące zdań'] },
  { id: 'games', name: 'Gry', unit: 'rozegranych rund', tiers: [5, 25, 100, 300, 1000],
    names: ['Pierwsze rundy', 'Stały gracz', 'Setka rund', 'Zawodowiec', 'Tysiąc rund'] },
  { id: 'reading', name: 'Czytanie', unit: 'przeczytanych tekstów', tiers: [1, 5, 12, 30, 100],
    names: ['Pierwsza czytanka', 'Pięć tekstów', 'Tuzin tekstów', 'Mól książkowy', 'Sto tekstów'] },
];

const round3 = (x: number) => pyRound(x * 1000) / 1000;

function badge(track: Track, value: number) {
  const reached = track.tiers.filter((t) => value >= t).length;
  const next = reached < track.tiers.length ? track.tiers[reached] : null;
  const prev = reached ? track.tiers[reached - 1] : 0;
  return {
    id: track.id,
    name: track.name,
    unit: track.unit,
    value,
    tiers: [...track.tiers],
    tier: reached,
    tier_count: track.tiers.length,
    title: reached ? track.names[reached - 1] : null,
    next,
    next_title: next !== null ? track.names[reached] : null,
    progress: next === null ? 1.0 : round3((value - prev) / (next - prev)),
  };
}

export async function overview(db: D1Database, user: CurrentUser, now: number) {
  const today = stats.localDay(user, now);
  const [dailyRes, spokenRes, gamesRes, readingRes, countsRes, decksRes, perfectRes] = await db.batch([
    db.prepare('SELECT * FROM daily_stats WHERE user_id = ?').bind(user.id),
    db.prepare('SELECT date, good, almost, bad FROM speaking_rounds WHERE user_id = ?').bind(user.id),
    db.prepare('SELECT date, correct, wrong FROM game_rounds WHERE user_id = ?').bind(user.id),
    db.prepare('SELECT date, correct FROM reading_rounds WHERE user_id = ?').bind(user.id),
    db
      .prepare(
        `SELECT
           (SELECT count(*) FROM user_item_state s JOIN items i ON i.id = s.item_id
             WHERE s.user_id = ?1 AND s.direction = 'recognition' AND i.type = 'word' AND s.state = 'review') AS known,
           (SELECT count(*) FROM user_item_state s JOIN items i ON i.id = s.item_id
             WHERE s.user_id = ?1 AND s.direction = 'recognition' AND i.type = 'word' AND s.state = 'review'
               AND s.stability >= ?2) AS mastered,
           (SELECT count(*) FROM items WHERE verified = 1 AND type = 'word') AS words_total`,
      )
      .bind(user.id, MASTERED_STABILITY_DAYS),
    db
      .prepare(
        `WITH deck_words AS (
           SELECT di.deck_id, d.is_shared, count(DISTINCT di.item_id) AS words
             FROM deck_items di JOIN items i ON i.id = di.item_id JOIN decks d ON d.id = di.deck_id
            WHERE i.type = 'word' AND (d.is_shared = 1 OR d.owner_id = ?1)
            GROUP BY di.deck_id, d.is_shared),
         deck_known AS (
           SELECT di.deck_id, count(DISTINCT di.item_id) AS known
             FROM deck_items di JOIN items i ON i.id = di.item_id
             JOIN user_item_state s ON s.item_id = di.item_id AND s.user_id = ?1
                                   AND s.direction = 'recognition' AND s.state = 'review'
            WHERE i.type = 'word'
            GROUP BY di.deck_id)
         SELECT count(*) AS n FROM deck_words w JOIN deck_known k ON k.deck_id = w.deck_id
          WHERE k.known >= w.words AND (w.words >= ?2 OR w.is_shared = 0)`,
      )
      .bind(user.id, MIN_DECK_WORDS),
    db
      .prepare(
        `SELECT count(*) AS n FROM study_sessions
          WHERE user_id = ? AND finished_at IS NOT NULL AND completed_count >= ? AND correct_count >= completed_count`,
      )
      .bind(user.id, PERFECT_SESSION_MIN),
  ]);
  const daily = (dailyRes.results ?? []).map((r: any) => ({ ...r, goal_met: bool(r.goal_met) })) as Omit<stats.DailyStat, 'game_hits'>[];
  // Punkty spoza fiszek: mówienie, gry i czytanie, zebrane po dniach.
  const extraXp = new Map<string, number>();
  let spoken = 0;
  for (const row of (spokenRes.results ?? []) as any[]) {
    extraXp.set(row.date, (extraXp.get(row.date) ?? 0) + speakingXp(row.good, row.almost, row.bad));
    spoken += row.good + row.almost + row.bad;
  }
  const games = (gamesRes.results ?? []) as { date: string; correct: number; wrong: number }[];
  const texts = (readingRes.results ?? []) as { date: string; correct: number }[];
  const addXp = (date: string, xp: number) => extraXp.set(date, (extraXp.get(date) ?? 0) + xp);
  for (const row of games) addXp(row.date, gameXp(row.correct, row.wrong));
  for (const row of texts) addXp(row.date, readingXp(row.correct));
  const xpTotal = daily.reduce((s, d) => s + xpOf(d), 0) + [...extraXp.values()].reduce((a, b) => a + b, 0);
  const todayRow = daily.find((d) => d.date === today);
  const xpToday = (todayRow ? xpOf(todayRow) : 0) + (extraXp.get(today) ?? 0);
  const answers = daily.reduce((s, d) => s + d.reviews_count, 0);
  const goalDays = new Set(daily.filter((d) => d.goal_met).map((d) => d.date));
  const level = levelFor(xpTotal);
  const [title, subtitle] = titleFor(level);
  const floor = levelFloor(level);
  const ceiling = levelFloor(level + 1);

  const counts = (countsRes.results?.[0] ?? {}) as any;
  const known = Number(counts.known ?? 0);
  const mastered = Number(counts.mastered ?? 0);
  const wordsTotal = Number(counts.words_total ?? 0);
  const decksDone = Number((decksRes.results?.[0] as any)?.n ?? 0);
  const perfect = Number((perfectRes.results?.[0] as any)?.n ?? 0);

  const streak = stats.streakFrom(goalDays, today);
  const bestStreak = Math.max(longestRun(goalDays), streak);
  const values: Record<string, number> = {
    words: known,
    streak: bestStreak,
    mastered,
    answers,
    decks: decksDone,
    perfect,
    speaking: spoken,
    games: games.length,
    reading: texts.length,
  };
  const badges = TRACKS.map((t) => badge(t, values[t.id]));

  const goals: [number, number, ReturnType<typeof badge>, number][] = [];
  for (const b of badges) {
    const value = b.id === 'streak' ? streak : b.value;
    const ahead = b.tiers.filter((t) => t > value);
    if (!ahead.length) continue;
    const target = ahead[0];
    const below = b.tiers.filter((t) => t <= value);
    const start = below.length ? below[below.length - 1] : 0;
    goals.push([1 - (value - start) / (target - start), target - value, b, target]);
  }
  goals.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let nextGoal = null;
  if (goals.length) {
    const [, missing, b, target] = goals[0];
    const track = TRACKS.find((t) => t.id === b.id)!;
    nextGoal = { badge: b.id, title: track.names[track.tiers.indexOf(target)], missing, unit: b.unit, target };
  }

  const week = [];
  for (let offset = 6; offset >= 0; offset--) {
    const day = addDays(today, -offset);
    const row = daily.find((d) => d.date === day);
    week.push({
      date: day,
      reviews: row?.reviews_count ?? 0,
      xp: (row ? xpOf(row) : 0) + (extraXp.get(day) ?? 0),
      goal_met: Boolean(row && row.goal_met),
    });
  }
  return {
    xp: {
      total: xpTotal,
      today: xpToday,
      level,
      title,
      subtitle,
      level_start: floor,
      next_level_at: ceiling,
      progress: round3((xpTotal - floor) / (ceiling - floor)),
    },
    streak,
    best_streak: bestStreak,
    words: { known, mastered, total: wordsTotal },
    badges,
    next_goal: nextGoal,
    week,
  };
}

export { first };
