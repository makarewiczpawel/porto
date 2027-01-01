import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { linkOwner, tokenHash, usePasswordLink } from '../src/services/passwordLinks';

const { DatabaseSync } = process.getBuiltinModule('node:sqlite');
const NOW = Date.parse('2027-01-01T12:00:00Z');

/** Tyle z D1, ile potrzeba: prepare/bind/first i batch na prawdziwym SQLite. */
function fakeD1() {
  const sqlite = new DatabaseSync(':memory:');
  for (const file of ['0001_init', '0005_password_links']) {
    sqlite.exec(readFileSync(new URL(`../migrations/${file}.sql`, import.meta.url), 'utf8'));
  }
  const prepare = (sql: string) => ({
    bind: (...params: any[]) => ({
      first: async () => sqlite.prepare(sql).get(...params) ?? null,
      run: () => ({ meta: { changes: Number(sqlite.prepare(sql).run(...params).changes) } }),
    }),
  });
  return { sqlite, db: { prepare, batch: async (list: any[]) => list.map((s) => s.run()) } as unknown as D1Database };
}

describe('jednorazowy link do hasła', () => {
  let box: ReturnType<typeof fakeD1>;
  const password = (id: string) => (box.sqlite.prepare('SELECT password_hash AS p FROM users WHERE id = ?').get(id) as any).p;
  const link = async (token: string, user: string, expires: string) =>
    box.sqlite.prepare('INSERT INTO password_links (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(await tokenHash(token), user, expires);

  beforeEach(async () => {
    box = fakeD1();
    for (const id of ['ana', 'rui']) {
      box.sqlite.prepare('INSERT INTO users (id, email, password_hash, display_name, created_at) VALUES (?, ?, ?, ?, ?)').run(id, `${id}@example.com`, 'stare', id, 'x');
    }
    await link('dobry', 'ana', '2027-01-08T12:00:00.000Z');
    await link('drugi', 'ana', '2027-01-08T12:00:00.000Z');
    await link('stary', 'rui', '2027-01-01T11:59:59.000Z');
  });

  it('zmienia hasło tylko swojej osobie i tylko raz', async () => {
    expect((await linkOwner(box.db, 'dobry', NOW))?.id).toBe('ana');
    expect(await usePasswordLink(box.db, 'dobry', 'nowe', NOW)).toBe(true);
    expect([password('ana'), password('rui')]).toEqual(['nowe', 'stare']);
    expect(await linkOwner(box.db, 'dobry', NOW)).toBeNull();
    expect(await usePasswordLink(box.db, 'dobry', 'cudze', NOW)).toBe(false);
    expect(password('ana')).toBe('nowe');
  });
  it('po zmianie hasła nie działa też drugi link tej osoby', async () => {
    await usePasswordLink(box.db, 'dobry', 'nowe', NOW);
    expect(await linkOwner(box.db, 'drugi', NOW)).toBeNull();
  });
  it('przeterminowany i zmyślony link nic nie zmieniają', async () => {
    for (const token of ['stary', 'zmyslony']) {
      expect(await linkOwner(box.db, token, NOW)).toBeNull();
      expect(await usePasswordLink(box.db, token, 'nowe', NOW)).toBe(false);
    }
    expect([password('ana'), password('rui')]).toEqual(['stare', 'stare']);
  });
});
