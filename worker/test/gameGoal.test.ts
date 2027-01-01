import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { doneOn, recordActivityStmt, todayStat } from '../src/services/stats';
import type { CurrentUser } from '../src/env';

// Vite nie zna jeszcze `node:sqlite`, więc moduł bierze się prosto z Node.
const { DatabaseSync } = process.getBuiltinModule('node:sqlite');
const migration = (name: string) => readFileSync(new URL(`../migrations/${name}.sql`, import.meta.url), 'utf8');

const now = Date.parse('2027-01-02T12:00:00Z');
const user = { id: 'u', timezone: 'Europe/Warsaw', settings: { daily_goal: 25 } } as unknown as CurrentUser;

function setup() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(migration('0001_init'));
  sqlite.exec(migration('0002_games_reading'));
  sqlite.exec('PRAGMA foreign_keys = OFF');
  const numbered = (params: any[]) => Object.fromEntries(params.map((p, i) => [`?${i + 1}`, p]));
  const d1 = {
    prepare: (sql: string) => ({
      bind: (...params: any[]) => {
        const args = /\?1/.test(sql) ? [numbered(params)] : params;
        return {
          run: async () => sqlite.prepare(sql).run(...args),
          first: async () => sqlite.prepare(sql).get(...args) ?? null,
        };
      },
    }),
  } as unknown as D1Database;
  let id = 0;
  const round = (date: string, correct: number, wrong: number) =>
    sqlite
      .prepare("INSERT INTO game_rounds (id, user_id, date, game, correct, wrong, created_at) VALUES (?, 'u', ?, 'pary', ?, ?, ?)")
      .run(String(id++), date, correct, wrong, `${date}T10:00:00.000Z`);
  return { sqlite, d1, round };
}

describe('gry w celu dnia', () => {
  it('same gry zaliczają dzień, gdy trafień jest tyle, co w celu', async () => {
    const { d1, round } = setup();
    round('2027-01-02', 24, 0);
    await recordActivityStmt(d1, user, now, {}).run();
    expect(await todayStat(d1, user, now)).toMatchObject({ reviews_count: 0, game_hits: 24, goal_met: false });
    round('2027-01-02', 3, 2);
    await recordActivityStmt(d1, user, now, {}).run();
    const day = await todayStat(d1, user, now);
    expect(day).toMatchObject({ reviews_count: 0, goal_met: true });
    expect(doneOn(day)).toBe(25);
  });

  it('karty i gry sumują się w obu kolejnościach, a klikanie na oślep nic nie daje', async () => {
    const { d1, round } = setup();
    await recordActivityStmt(d1, user, now, { reviews: 15 }).run();
    round('2027-01-02', 30, 30);
    round('2027-01-01', 30, 0);
    await recordActivityStmt(d1, user, now, {}).run();
    expect(await todayStat(d1, user, now)).toMatchObject({ game_hits: 0, goal_met: false });
    round('2027-01-02', 8, 0);
    await recordActivityStmt(d1, user, now, { reviews: 2 }).run();
    expect(await todayStat(d1, user, now)).toMatchObject({ reviews_count: 17, game_hits: 8, goal_met: true });
  });

  it('migracja zalicza dawne dni z grami i niczego nie odbiera', () => {
    const { sqlite, round } = setup();
    const day = (date: string, reviews: number, goal: number) =>
      sqlite.prepare("INSERT INTO daily_stats (user_id, date, reviews_count, goal_met) VALUES ('u', ?, ?, ?)").run(date, reviews, goal);
    round('2026-12-29', 30, 2); // same gry
    round('2026-12-30', 10, 0); // gry z kartami
    day('2026-12-30', 15, 0);
    round('2026-12-31', 10, 0); // za mało
    day('2027-01-01', 20, 1); // zaliczony przy dawnym, niższym celu
    round('2027-01-01', 1, 0);
    sqlite.exec(migration('0006_game_goal_days'));
    const rows = sqlite.prepare('SELECT date, reviews_count AS r, goal_met AS g FROM daily_stats ORDER BY date').all();
    expect(rows.map((x: any) => [x.date, x.r, x.g])).toEqual([
      ['2026-12-29', 0, 1],
      ['2026-12-30', 15, 1],
      ['2027-01-01', 20, 1],
    ]);
  });
});
