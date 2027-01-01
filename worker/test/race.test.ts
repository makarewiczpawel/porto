import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GAME_HITS_SQL, RACE_SQL, gameKm, gameRows, standings, weekStart } from '../src/services/race';

// Vite nie zna jeszcze `node:sqlite`, więc moduł bierze się prosto z Node.
const { DatabaseSync } = process.getBuiltinModule('node:sqlite');

const people = [
  { id: 'a', name: 'Ana' },
  { id: 'b', name: 'Rui' },
];
const at = (text: string) => Date.parse(text);

describe('regaty: tabela', () => {
  it('tydzień zaczyna się w poniedziałek, także w niedzielę i przed startem', () => {
    expect(weekStart('2026-12-28')).toBe('2026-12-28');
    expect(weekStart('2027-01-03')).toBe('2026-12-28');
    expect(weekStart('2027-01-04')).toBe('2027-01-04');
    expect(weekStart('2026-12-27')).toBe('2026-12-21');
  });

  it('w poniedziałek liczy od zera, a suma i wygrany tydzień zostają', () => {
    const rows = [
      { user_id: 'a', hour: '2026-12-29T10', km: 12 },
      { user_id: 'b', hour: '2026-12-30T10', km: 20 },
      { user_id: 'a', hour: '2027-01-04T10', km: 3 },
    ];
    const table = standings(people, rows, 'a', at('2027-01-04T12:00:00Z'));
    expect(table.week_start).toBe('2027-01-04');
    expect(table.days_left).toBe(7);
    expect(table.riders).toEqual([
      { name: 'Ana', me: true, week: 3, total: 15, wins: 0 },
      { name: 'Rui', me: false, week: 0, total: 20, wins: 1 },
    ]);
  });

  it('granica tygodnia to północ w Warszawie, nie w UTC', () => {
    // 23:00 UTC w niedzielę to już poniedziałek w Polsce.
    const rows = [{ user_id: 'a', hour: '2027-01-03T23', km: 5 }];
    expect(standings(people, rows, 'a', at('2027-01-04T08:00:00Z')).riders[0].week).toBe(5);
    expect(standings(people, rows, 'a', at('2027-01-03T22:59:00Z')).days_left).toBe(1);
  });

  it('samotny tydzień nie jest wygraną, a remis wygrywają oboje', () => {
    const alone = [{ user_id: 'a', hour: '2026-12-29T10', km: 12 }];
    const now = at('2027-01-05T12:00:00Z');
    expect(standings(people, alone, 'a', now).riders[0].wins).toBe(0);
    const tie = [...alone, { user_id: 'b', hour: '2026-12-29T11', km: 12 }];
    expect(standings(people, tie, 'a', now).riders.map((r) => r.wins)).toEqual([1, 1]);
  });
});

describe('regaty: kilometry z historii', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../migrations/0001_init.sql', import.meta.url), 'utf8'));
  db.exec('PRAGMA foreign_keys = OFF');
  const columns = (table: string) =>
    (db.prepare(`SELECT name, type, "notnull" AS nn, dflt_value AS def, pk FROM pragma_table_info('${table}')`).all() as any[]);
  /** Wstawia wiersz, a wymagane kolumny bez znaczenia dla testu wypełnia byle czym. */
  const insert = (table: string, values: Record<string, unknown>) => {
    const row: Record<string, any> = { ...values };
    for (const col of columns(table)) {
      if (!(col.name in row) && col.nn && col.def === null && !(col.pk && /INT/i.test(col.type))) row[col.name] = /INT|REAL/i.test(col.type) ? 0 : 'x';
    }
    const names = Object.keys(row);
    db.prepare(`INSERT INTO ${table} (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`).run(...names.map((n) => row[n]));
  };
  db.exec(readFileSync(new URL('../migrations/0002_games_reading.sql', import.meta.url), 'utf8'));
  insert('items', { id: 'slowo', type: 'word', pt: 'casa', pl: 'dom' });
  insert('items', { id: 'zdanie', type: 'sentence', pt: 'Olá.', pl: 'Cześć.' });
  let index = 0;
  const review = (user: string, when: string, mode: string, ok: number, item = 'slowo', direction = 'recognition') =>
    insert('reviews', { user_id: user, item_id: item, direction, session_id: null, question_index: index++, mode, rating: 3, is_correct: ok, reviewed_at: when });
  const km = (user: string) =>
    (db.prepare(RACE_SQL).all('2026-12-27T23:00:00.000Z') as any[]).filter((r) => r.user_id === user).reduce((s, r) => s + r.km, 0);

  it('nowe słowo i powtórka w tej samej godzinie nic nie dają', () => {
    review('nowe', '2026-12-29T10:00:00.000Z', 'flashcard', 1);
    review('nowe', '2026-12-29T10:05:00.000Z', 'typing', 1);
    expect(km('nowe')).toBe(0);
  });
  it('z pamięci 2, z wyboru 1, pomyłka 0', () => {
    review('formy', '2026-12-20T10:00:00.000Z', 'flashcard', 1);
    review('formy', '2026-12-28T10:00:00.000Z', 'typing', 1);
    review('formy', '2026-12-29T10:00:00.000Z', 'mcq_pt_pl', 1);
    review('formy', '2026-12-30T10:00:00.000Z', 'cloze', 0);
    expect(km('formy')).toBe(3);
  });
  it('fiszka daje 1 także przy uczciwym „Znów”', () => {
    review('fiszka', '2026-12-28T10:00:00.000Z', 'flashcard', 1);
    review('fiszka', '2026-12-29T10:00:00.000Z', 'flashcard', 0);
    review('fiszka', '2026-12-30T10:00:00.000Z', 'flashcard', 1);
    expect(km('fiszka')).toBe(2);
  });
  it('nauka sprzed startu, zdania i cudze powtórki się nie liczą', () => {
    review('inne', '2026-12-01T10:00:00.000Z', 'typing', 1);
    review('inne', '2026-12-20T10:00:00.000Z', 'typing', 1);
    review('inne', '2026-12-20T10:00:00.000Z', 'word_bank', 1, 'zdanie');
    review('inne', '2026-12-29T10:00:00.000Z', 'word_bank', 1, 'zdanie');
    review('obok', '2026-12-29T10:00:00.000Z', 'typing', 1);
    expect(km('inne')).toBe(0);
    expect(km('obok')).toBe(0);
  });
  it('gry: pomyłka odejmuje trafienie, a zgadywanie nie schodzi poniżej zera', () => {
    const round = (id: string, when: string, correct: number, wrong: number) =>
      insert('game_rounds', { id, user_id: 'gracz', date: when.slice(0, 10), game: 'pary', correct, wrong, created_at: when });
    round('1', '2026-12-29T10:00:00.000Z', 9, 4);
    round('2', '2026-12-29T10:10:00.000Z', 3, 20);
    round('3', '2026-12-20T10:00:00.000Z', 50, 0);
    expect((db.prepare(GAME_HITS_SQL).all('2026-12-27T23:00:00.000Z') as any[]).map((r) => ({ ...r }))).toEqual([
      { user_id: 'gracz', hour: '2026-12-29T10', hits: 5 },
    ]);
  });
});

describe('regaty: kilometry z gier', () => {
  it('1 km za 5 trafień, najwyżej 10 dziennie', () => {
    expect([0, 4, 5, 49, 50, 400].map(gameKm)).toEqual([0, 0, 1, 9, 10, 10]);
  });
  it('sufit działa na dobę w Warszawie, nie na rundę i nie na dobę UTC', () => {
    const rows = gameRows([
      { user_id: 'a', hour: '2026-12-29T10', hits: 40 },
      { user_id: 'a', hour: '2026-12-29T20', hits: 40 },
      { user_id: 'a', hour: '2026-12-29T23', hits: 7 },
      { user_id: 'b', hour: '2026-12-29T10', hits: 3 },
    ]);
    expect(rows.map((r) => [r.user_id, r.km])).toEqual([['a', 10], ['a', 1], ['b', 0]]);
  });
});
