/** Ustawienia, słownik, talie, własne pozycje i import — jak app/routers/content.py. */
import { Hono } from 'hono';
import type { AppEnv, CurrentUser } from '../env';
import { all, first, iso, json, run, uuid } from '../db';
import { conflict, forbidden, notFound } from '../http';
import { jsonBody, parse, isUuid, normalizeUuid } from '../validate';
import { requireUser } from '../auth';
import { deckOut, itemOut, settingsOut } from '../serialize';
import { type Catalog, type Deck, type Item, deckFromRow, displayPt, isWord, loadCatalog, loadItem, loadItems } from '../services/catalog';
import { audioIndex } from '../services/voiceLibrary';
import { deckCountsSql, deckListed } from '../services/taskBuilder';
import * as importer from '../services/importer';
import { DEFAULT_DECK_NAME, defaultDeck, insertDeck, nextPosition, slugify, splitArticle } from '../services/lexicon';

export const content = new Hono<AppEnv>();
content.use('*', requireUser);

const collator = new Intl.Collator('pt', { sensitivity: 'variant', ignorePunctuation: false });

async function withAudio(db: D1Database, rows: Item[], user: CurrentUser) {
  const recordings = await audioIndex(db, rows, user.settings.tts_voice, false);
  return rows.map((row) => itemOut(row, recordings.get(row.id) ?? {}));
}

// ── ustawienia ───────────────────────────────────────────────────────────
const SettingsPatch = {
  daily_goal: { t: 'int' as const, ge: 1, le: 500, opt: true, nullable: true },
  new_per_day: { t: 'int' as const, ge: 0, le: 100, opt: true, nullable: true },
  review_limit: { t: 'int' as const, ge: 1, le: 500, opt: true, nullable: true },
  desired_retention: { t: 'float' as const, ge: 0.7, le: 0.97, opt: true, nullable: true },
  enabled_modes: { t: 'list' as const, of: { t: 'str' as const }, opt: true, nullable: true },
  tts_voice: { t: 'str' as const, max: 64, opt: true, nullable: true },
  tts_speed: { t: 'float' as const, ge: 0.5, le: 2.0, opt: true, nullable: true },
  autoplay_audio: { t: 'bool' as const, opt: true, nullable: true },
  accent_strict: { t: 'bool' as const, opt: true, nullable: true },
};

content.get('/settings', (c) => c.json(settingsOut(c.get('user').settings)));

content.patch('/settings', async (c) => {
  const user = c.get('user');
  const body = parse<Record<string, unknown>>(SettingsPatch, await jsonBody(c.req.raw));
  const sets: string[] = [];
  const values: unknown[] = [];
  for (const [field, value] of Object.entries(body)) {
    sets.push(`${field} = ?`);
    values.push(field === 'enabled_modes' && value !== null ? JSON.stringify(value) : value);
    (user.settings as any)[field] = field === 'enabled_modes' && value !== null ? JSON.stringify(value) : typeof value === 'boolean' ? (value ? 1 : 0) : value;
  }
  if (sets.length) await run(c.env.DB, `UPDATE user_settings SET ${sets.join(', ')} WHERE user_id = ?`, ...values, user.id);
  return c.json(settingsOut(user.settings));
});

// ── słownik ──────────────────────────────────────────────────────────────
content.get('/items', async (c) => {
  const user = c.get('user');
  const q = parse<any>(
    {
      search: { t: 'str', max: 100, opt: true },
      level: { t: 'str', max: 2, opt: true },
      type: { t: 'str', max: 16, opt: true },
      pos: { t: 'str', max: 16, opt: true },
      deck_id: { t: 'uuid', opt: true },
      verified: { t: 'bool', opt: true },
      page: { t: 'int', ge: 1, def: 1 },
      per_page: { t: 'int', ge: 1, le: 100, def: 30 },
    },
    c.req.query(),
    'query',
  );
  const catalog = await loadCatalog(c.env.DB);
  const needle = q.search ? q.search.trim().toLowerCase() : null;
  const inDeck = q.deck_id ? new Set((catalog.linksByDeck.get(q.deck_id) ?? []).map((l) => l.item_id)) : null;
  const rows = [...catalog.items.values()].filter((item) => {
    if (!isWord(item)) return false;
    if (needle && !item.pt.toLowerCase().includes(needle) && !item.pl.toLowerCase().includes(needle)) return false;
    if (q.level && item.cefr_level !== q.level.toUpperCase()) return false;
    if (q.type && item.type !== q.type) return false;
    if (q.pos && item.part_of_speech !== q.pos) return false;
    if (q.verified !== undefined && item.verified !== q.verified) return false;
    return inDeck === null || inDeck.has(item.id);
  });
  rows.sort((a, b) => collator.compare(a.pt, b.pt));
  const page = rows.slice((q.page - 1) * q.per_page, q.page * q.per_page);
  return c.json({ items: await withAudio(c.env.DB, page, user), total: rows.length, page: q.page, per_page: q.per_page });
});

function csvCell(value: string): string {
  return /[";\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

content.get('/items/export', async (c) => {
  const q = parse<any>(
    { format: { t: 'str', pattern: /^(csv|json)$/, def: 'csv' }, mine_only: { t: 'bool', def: false } },
    c.req.query(),
    'query',
  );
  const catalog = await loadCatalog(c.env.DB);
  let rows = [...catalog.items.values()];
  if (q.mine_only) rows = rows.filter((r) => r.source !== 'seed');
  rows.sort((a, b) => collator.compare(a.cefr_level, b.cefr_level) || collator.compare(a.pt, b.pt));
  const deckNames = new Map<string, string[]>();
  for (const link of catalog.links) {
    const deck = catalog.decks.get(link.deck_id);
    if (deck) (deckNames.get(link.item_id) ?? deckNames.set(link.item_id, []).get(link.item_id)!).push(deck.name);
  }
  const stamp = new Date().toISOString().slice(0, 10);
  if (q.format === 'json') {
    const payload = {
      exported_at: new Date().toISOString(),
      count: rows.length,
      items: rows.map((row) => ({
        pt: row.pt,
        pl: row.pl,
        article: row.article,
        gender: row.gender,
        type: row.type,
        part_of_speech: row.part_of_speech,
        cefr_level: row.cefr_level,
        plural: row.plural,
        notes: row.notes,
        source: row.source,
        decks: deckNames.get(row.id) ?? [],
        examples: row.examples.map((e) => ({ pt: e.pt, pl: e.pl })),
      })),
    };
    return new Response(JSON.stringify(payload, null, 2), {
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'content-disposition': `attachment; filename="porto-${stamp}.json"`,
      },
    });
  }
  const lines = [['pt', 'pl', 'poziom', 'typ', 'rodzajnik', 'rodzaj', 'notatka', 'przyklad_pt', 'przyklad_pl'].join(';')];
  for (const row of rows) {
    const ex = row.examples[0];
    lines.push(
      [row.pt, row.pl, row.cefr_level, row.type, row.article ?? '', row.gender ?? '', row.notes ?? '', ex?.pt ?? '', ex?.pl ?? '']
        .map(csvCell)
        .join(';'),
    );
  }
  return new Response('﻿' + lines.join('\n') + '\n', {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="porto-${stamp}.csv"`,
    },
  });
});

export async function itemDetail(db: D1Database, user: CurrentUser, itemId: string) {
  const item = await loadItem(db, itemId);
  if (!item) throw notFound('ITEM_NOT_FOUND', 'Nie ma takiej pozycji.');
  const [cards, decks] = await db.batch([
    db.prepare('SELECT direction, state, due, reps, lapses, suspended FROM user_item_state WHERE user_id = ? AND item_id = ?').bind(user.id, itemId),
    db.prepare('SELECT d.name FROM decks d JOIN deck_items di ON di.deck_id = d.id WHERE di.item_id = ?').bind(itemId),
  ]);
  const recordings = (await audioIndex(db, [item], user.settings.tts_voice, false)).get(item.id) ?? {};
  const out = itemOut(item, recordings);
  out.reply_audio_url = recordings.reply ?? null;
  const firstPt = item.examples[0]?.pt ?? null;
  return {
    ...out,
    examples: item.examples.map((e) => ({ id: e.id, pt: e.pt, pl: e.pl, audio_url: e.pt === firstPt ? (recordings.example ?? null) : null })),
    cards: ((cards.results ?? []) as any[]).map((s) => ({
      direction: s.direction,
      state: s.state,
      due: s.due,
      reps: s.reps,
      lapses: s.lapses,
      suspended: Boolean(s.suspended),
    })),
    decks: ((decks.results ?? []) as any[]).map((d) => d.name),
  };
}

function pathUuid(value: string, code: string, message: string): string {
  if (!isUuid(value)) throw notFound(code, message);
  return normalizeUuid(value);
}

content.get('/items/:id', async (c) =>
  c.json(await itemDetail(c.env.DB, c.get('user'), pathUuid(c.req.param('id'), 'ITEM_NOT_FOUND', 'Nie ma takiej pozycji.'))),
);

// ── talie ────────────────────────────────────────────────────────────────
content.get('/decks', async (c) => {
  const user = c.get('user');
  const [decks, counts] = await Promise.all([
    all(c.env.DB, 'SELECT * FROM decks WHERE is_shared = 1 OR owner_id = ?', user.id),
    deckCountsSql(c.env.DB, user.id, Date.now()),
  ]);
  const visible = decks.map(deckFromRow).sort((a, b) => a.position - b.position || collator.compare(a.name, b.name));
  return c.json(visible.filter((d) => deckListed(d, counts.get(d.id))).map((d) => deckOut(d, counts.get(d.id))));
});

content.get('/decks/:id', async (c) => {
  const user = c.get('user');
  const deckId = pathUuid(c.req.param('id'), 'DECK_NOT_FOUND', 'Nie ma takiej talii.');
  const q = parse<any>({ page: { t: 'int', ge: 1, def: 1 }, per_page: { t: 'int', ge: 1, le: 300, def: 100 } }, c.req.query(), 'query');
  const row = await first(c.env.DB, 'SELECT * FROM decks WHERE id = ?', deckId);
  const deck = row ? deckFromRow(row) : null;
  if (!deck || !(deck.is_shared || deck.owner_id === user.id)) throw notFound('DECK_NOT_FOUND', 'Nie ma takiej talii.');
  const ids = await all<{ id: string }>(
    c.env.DB,
    `SELECT i.id FROM items i JOIN deck_items di ON di.item_id = i.id
      WHERE di.deck_id = ? AND i.type = 'word' ORDER BY di.position LIMIT ? OFFSET ?`,
    deckId,
    q.per_page,
    (q.page - 1) * q.per_page,
  );
  const [loaded, counts] = await Promise.all([
    loadItems(c.env.DB, ids.map((r) => r.id)),
    deckCountsSql(c.env.DB, user.id, Date.now()),
  ]);
  const byId = new Map(loaded.map((i) => [i.id, i]));
  const page = ids.map((r) => byId.get(r.id)).filter((i): i is Item => Boolean(i));
  return c.json({ ...deckOut(deck, counts.get(deckId)), items: await withAudio(c.env.DB, page, user) });
});

async function ownDeckOr404(db: D1Database, user: CurrentUser, deckId: string): Promise<Deck> {
  const row = await first(db, 'SELECT * FROM decks WHERE id = ?', deckId);
  const deck = row ? deckFromRow(row) : null;
  if (!deck || (deck.owner_id !== user.id && !deck.is_shared)) throw notFound('DECK_NOT_FOUND', 'Nie ma takiej talii.');
  return deck;
}

async function createOwnDeck(db: D1Database, user: CurrentUser, name: string, description: string | null = null, icon: string | null = null) {
  const deck: Deck = {
    id: uuid(),
    slug: slugify(name, user.id),
    name: name.trim(),
    description,
    cefr_level: null,
    icon,
    is_shared: false,
    owner_id: user.id,
    position: 100,
    created_at: iso(),
  };
  try {
    await insertDeck(db, deck);
  } catch (exc) {
    if (String(exc).includes('UNIQUE')) throw conflict('DECK_EXISTS', 'Masz już talię o tej nazwie.');
    throw exc;
  }
  return deck;
}

content.post('/decks', async (c) => {
  const body = parse<any>(
    {
      name: { t: 'str', min: 1, max: 120 },
      description: { t: 'str', max: 300, opt: true, nullable: true },
      icon: { t: 'str', max: 16, opt: true, nullable: true },
    },
    await jsonBody(c.req.raw),
  );
  const deck = await createOwnDeck(c.env.DB, c.get('user'), body.name, body.description ?? null, body.icon ?? null);
  return c.json(deckOut(deck), 201);
});

// ── własne pozycje ───────────────────────────────────────────────────────
const ItemCreateIn = {
  pt: { t: 'str' as const, min: 1, max: 200 },
  pl: { t: 'str' as const, min: 1, max: 200 },
  type: { t: 'str' as const, values: ['word'], def: 'word' },
  article: { t: 'str' as const, max: 8, opt: true, nullable: true },
  gender: { t: 'str' as const, values: ['m', 'f', 'mf'], opt: true, nullable: true },
  part_of_speech: { t: 'str' as const, max: 16, opt: true, nullable: true },
  cefr_level: { t: 'str' as const, values: ['A1', 'A2', 'B1', 'B2', 'C1'], def: 'A1' },
  notes: { t: 'str' as const, max: 500, opt: true, nullable: true },
  pt_alt: { t: 'list' as const, of: { t: 'str' as const }, max: 5, def: () => [] },
  pl_alt: { t: 'list' as const, of: { t: 'str' as const }, max: 5, def: () => [] },
  example_pt: { t: 'str' as const, max: 300, opt: true, nullable: true },
  example_pl: { t: 'str' as const, max: 300, opt: true, nullable: true },
  deck_id: { t: 'uuid' as const, opt: true, nullable: true },
};

content.post('/items', async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const body = parse<any>(ItemCreateIn, await jsonBody(c.req.raw));
  const [pt, article] = splitArticle(body.pt, body.article);
  const pl = body.pl.trim();
  const existing = await first<{ id: string }>(db, 'SELECT id FROM items WHERE pt = ? AND pl = ?', pt, pl);
  if (existing) throw conflict('ITEM_EXISTS', 'Taka pozycja już jest w słowniku.', { item_id: existing.id });
  const deck = body.deck_id ? await ownDeckOr404(db, user, body.deck_id) : await defaultDeck(db, user.id);
  const id = uuid();
  const now = iso();
  const statements = [
    db
      .prepare(
        `INSERT INTO items (id, pt, pl, type, article, gender, part_of_speech, cefr_level, notes, pt_alt, pl_alt, source, verified, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'user', 1, ?, ?)`,
      )
      .bind(id, pt, pl, body.type, article, body.gender ?? null, body.part_of_speech ?? null, body.cefr_level, body.notes ?? null,
        body.pt_alt.length ? JSON.stringify(body.pt_alt) : null, body.pl_alt.length ? JSON.stringify(body.pl_alt) : null, user.id, now),
  ];
  if (body.example_pt && body.example_pl) {
    statements.push(
      db.prepare("INSERT INTO examples (id, item_id, pt, pl, source, created_at) VALUES (?, ?, ?, ?, 'user', ?)")
        .bind(uuid(), id, body.example_pt.trim(), body.example_pl.trim(), now),
    );
  }
  statements.push(
    db.prepare('INSERT INTO deck_items (deck_id, item_id, position) VALUES (?, ?, (SELECT coalesce(max(position), -1) + 1 FROM deck_items WHERE deck_id = ?))')
      .bind(deck.id, id, deck.id),
  );
  await db.batch(statements);
  return c.json(await itemDetail(db, user, id), 201);
});

content.patch('/items/:id', async (c) => {
  const user = c.get('user');
  const itemId = pathUuid(c.req.param('id'), 'ITEM_NOT_FOUND', 'Nie ma takiej pozycji.');
  const body = parse<Record<string, any>>(
    {
      pt: { t: 'str', min: 1, max: 200, opt: true, nullable: true },
      pl: { t: 'str', min: 1, max: 200, opt: true, nullable: true },
      article: { t: 'str', max: 8, opt: true, nullable: true },
      gender: { t: 'str', values: ['m', 'f', 'mf'], opt: true, nullable: true },
      part_of_speech: { t: 'str', max: 16, opt: true, nullable: true },
      cefr_level: { t: 'str', values: ['A1', 'A2', 'B1', 'B2', 'C1'], opt: true, nullable: true },
      notes: { t: 'str', max: 500, opt: true, nullable: true },
      pt_alt: { t: 'list', of: { t: 'str' }, max: 5, opt: true, nullable: true },
      pl_alt: { t: 'list', of: { t: 'str' }, max: 5, opt: true, nullable: true },
    },
    await jsonBody(c.req.raw),
  );
  const item = await first<{ source: string }>(c.env.DB, 'SELECT source FROM items WHERE id = ?', itemId);
  if (!item) throw notFound('ITEM_NOT_FOUND', 'Nie ma takiej pozycji.');
  if (item.source === 'seed') {
    throw forbidden('ITEM_READONLY', 'Pozycji z bazy startowej nie da się zmienić. Zawieś ją albo dodaj własną wersję.');
  }
  const sets: string[] = [];
  const values: unknown[] = [];
  for (const [field, value] of Object.entries(body)) {
    sets.push(`${field} = ?`);
    values.push(Array.isArray(value) ? JSON.stringify(value) : typeof value === 'string' ? value.trim() : value);
  }
  if (sets.length) await run(c.env.DB, `UPDATE items SET ${sets.join(', ')} WHERE id = ?`, ...values, itemId);
  return c.json(await itemDetail(c.env.DB, user, itemId));
});

content.delete('/items/:id', async (c) => {
  const itemId = pathUuid(c.req.param('id'), 'ITEM_NOT_FOUND', 'Nie ma takiej pozycji.');
  const item = await first<{ source: string }>(c.env.DB, 'SELECT source FROM items WHERE id = ?', itemId);
  if (!item) throw notFound('ITEM_NOT_FOUND', 'Nie ma takiej pozycji.');
  if (item.source === 'seed') {
    throw forbidden('ITEM_READONLY', 'Pozycji z bazy startowej nie da się skasować. Zawieś ją w szczegółach pozycji.');
  }
  await run(c.env.DB, 'PRAGMA foreign_keys = ON');
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM examples WHERE item_id = ?').bind(itemId),
    c.env.DB.prepare('DELETE FROM deck_items WHERE item_id = ?').bind(itemId),
    c.env.DB.prepare('DELETE FROM user_item_state WHERE item_id = ?').bind(itemId),
    c.env.DB.prepare('DELETE FROM reviews WHERE item_id = ?').bind(itemId),
    c.env.DB.prepare('DELETE FROM quiz_answers WHERE item_id = ?').bind(itemId),
    c.env.DB.prepare('DELETE FROM items WHERE id = ?').bind(itemId),
  ]);
  return c.body(null, 204);
});

// ── import CSV ───────────────────────────────────────────────────────────
content.post('/items/import', async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const body = parse<any>(
    {
      csv: { t: 'str', min: 1, max: 500_000 },
      deck_name: { t: 'str', max: 120, opt: true, nullable: true },
      deck_id: { t: 'uuid', opt: true, nullable: true },
      dry_run: { t: 'bool', def: false },
    },
    await jsonBody(c.req.raw),
  );
  const parsed = importer.parse(body.csv);
  const errors = parsed.problems.map((p) => ({ line: p.line, reason: p.reason, raw: p.raw }));
  const preview = parsed.rows.slice(0, 10);
  if (body.dry_run) return c.json({ created: 0, updated: 0, skipped_duplicates: 0, deck_id: null, preview, errors });

  let deck: Deck;
  if (body.deck_id) deck = await ownDeckOr404(db, user, body.deck_id);
  else if (body.deck_name) deck = await createOwnDeck(db, user, body.deck_name);
  else deck = await defaultDeck(db, user.id);

  const existingItems = new Map(
    (await all<{ id: string; pt: string; pl: string }>(db, 'SELECT id, pt, pl FROM items')).map((r) => [`${r.pt}\u0000${r.pl}`, r.id]),
  );
  const linked = new Set((await all<{ item_id: string }>(db, 'SELECT item_id FROM deck_items WHERE deck_id = ?', deck.id)).map((r) => r.item_id));
  let position = await nextPosition(db, deck.id);
  let created = 0;
  let skipped = 0;
  const now = iso();
  const statements: D1PreparedStatement[] = [];
  for (const row of parsed.rows) {
    const [pt, article] = splitArticle(row.pt, row.article);
    const key = `${pt}\u0000${row.pl}`;
    let itemId = existingItems.get(key);
    if (!itemId) {
      itemId = uuid();
      existingItems.set(key, itemId);
      statements.push(
        db.prepare(
          `INSERT INTO items (id, pt, pl, type, cefr_level, part_of_speech, article, gender, notes, source, verified, created_by, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'import', 1, ?, ?)`,
        ).bind(itemId, pt, row.pl, row.type, row.cefr_level, row.part_of_speech, article, row.gender, row.notes, user.id, now),
      );
      if (row.example_pt && row.example_pl) {
        statements.push(
          db.prepare("INSERT INTO examples (id, item_id, pt, pl, source, created_at) VALUES (?, ?, ?, ?, 'import', ?)")
            .bind(uuid(), itemId, row.example_pt, row.example_pl, now),
        );
      }
      created += 1;
    } else skipped += 1;
    if (!linked.has(itemId)) {
      linked.add(itemId);
      statements.push(db.prepare('INSERT INTO deck_items (deck_id, item_id, position) VALUES (?, ?, ?)').bind(deck.id, itemId, position));
      position += 1;
    }
  }
  if (statements.length) {
    for (let i = 0; i < statements.length; i += 80) await db.batch(statements.slice(i, i + 80));
  }
  return c.json({ created, updated: 0, skipped_duplicates: skipped, deck_id: deck.id, preview, errors });
});

export { DEFAULT_DECK_NAME, displayPt, json };
export type { Catalog };
