/**
 * Przeprowadzka z Railway: wgranie zrzutu tabel i nagrań.
 *
 * Działa tylko z nagłówkiem `x-admin-key` równym sekretowi ADMIN_IMPORT_KEY.
 * Bez tego sekretu trasy nie istnieją (404) — po przeprowadzce sekret się
 * usuwa i zostaje zwykłe API.
 */
import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { all } from '../db';
import { forbidden, notFound } from '../http';
import { r2Key } from '../services/tts';
import { secretEquals } from '../log';

export const admin = new Hono<AppEnv>();

admin.use('*', async (c, next) => {
  const key = c.env.ADMIN_IMPORT_KEY;
  if (!key) throw notFound('NOT_FOUND', 'Not Found');
  if (!(await secretEquals(c.req.header('x-admin-key'), key))) throw forbidden('FORBIDDEN', 'Brak dostępu.');
  await next();
});

/** Kolejność tabel tak, żeby klucze obce zawsze miały do czego wskazać. */
const TABLES = [
  'users', 'user_settings', 'items', 'examples', 'decks', 'deck_items', 'study_sessions', 'user_item_state', 'reviews',
  'daily_stats', 'speaking_rounds', 'quizzes', 'quiz_attempts', 'quiz_answers', 'audio_assets', 'ai_generation_jobs', 'ai_cache',
];

/** Wiersze jednej tabeli: {"table": "items", "rows": [{...}, ...], "replace": false}. */
admin.post('/import', async (c) => {
  const body = (await c.req.json()) as { table: string; rows: Record<string, unknown>[]; truncate?: boolean };
  if (!TABLES.includes(body.table)) throw notFound('TABLE_UNKNOWN', `Nieznana tabela ${body.table}`);
  const columns = (await all<{ name: string }>(c.env.DB, `SELECT name FROM pragma_table_info('${body.table}')`)).map((r) => r.name);
  const statements: D1PreparedStatement[] = [];
  if (body.truncate) statements.push(c.env.DB.prepare(`DELETE FROM ${body.table}`));
  for (const row of body.rows) {
    const cols = columns.filter((col) => col in row);
    statements.push(
      c.env.DB.prepare(`INSERT OR REPLACE INTO ${body.table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`).bind(
        ...cols.map((col) => {
          const v = row[col];
          if (v === undefined) return null;
          if (typeof v === 'boolean') return v ? 1 : 0;
          if (v !== null && typeof v === 'object') return JSON.stringify(v);
          return v;
        }),
      ),
    );
  }
  if (statements.length) await c.env.DB.batch(statements);
  return c.json({ table: body.table, written: body.rows.length });
});

admin.get('/counts', async (c) => {
  const out: Record<string, number> = {};
  for (const table of TABLES) {
    out[table] = Number((await all<{ n: number }>(c.env.DB, `SELECT count(*) AS n FROM ${table}`))[0]?.n ?? 0);
  }
  return c.json(out);
});

/** Jedno nagranie MP3 do R2. */
admin.put('/audio/:key{[0-9a-f]{64}}', async (c) => {
  const data = await c.req.arrayBuffer();
  await c.env.AUDIO.put(r2Key(c.req.param('key')), data, { httpMetadata: { contentType: 'audio/mpeg' } });
  return c.json({ ok: true, size: data.byteLength });
});

admin.get('/audio/:key{[0-9a-f]{64}}', async (c) => {
  const head = await c.env.AUDIO.head(r2Key(c.req.param('key')));
  return c.json({ exists: Boolean(head), size: head?.size ?? 0 });
});
