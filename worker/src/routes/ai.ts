/** Funkcje AI: zestawy, wyjaśnienia, ocena tłumaczeń, przykłady, rozbiór — jak app/routers/ai.py. */
import { Hono } from 'hono';
import { config, type AppEnv, type Ctx, type CurrentUser } from '../env';
import { logError } from '../log';
import { all, first, iso, json, run, uuid } from '../db';
import { badRequest, notFound, tooMany, unprocessable } from '../http';
import { isUuid, jsonBody, normalizeUuid, parse } from '../validate';
import { rateLimit, requireUser } from '../auth';
import { type Item, deckFromRow, displayPt, loadItem } from '../services/catalog';
import * as ai from '../services/ai';
import * as tts from '../services/tts';
import { insertDeck, nextPosition, slugify, splitArticle } from '../services/lexicon';
import { synthesizeForItems } from '../services/voiceLibrary';

export const aiRoutes = new Hono<AppEnv>();
aiRoutes.use('*', requireUser);

function fail(exc: unknown): never {
  if (exc instanceof ai.AIBudgetReached) throw tooMany('AI_BUDGET', exc.message);
  if (exc instanceof ai.AINotConfigured) throw unprocessable('AI_NOT_CONFIGURED', exc.message);
  if (exc instanceof ai.AIRefused) throw unprocessable('AI_REFUSED', exc.message);
  if (exc instanceof ai.AIError) throw unprocessable('AI_FAILED', exc.message);
  throw exc;
}
const costsMoney = (c: Ctx) => rateLimit(c, 'ai', 20, 3600, 'AI_RATE_LIMITED');

aiRoutes.get('/usage', async (c) => c.json(await ai.usage(c.env)));

async function knownWords(db: D1Database, user: CurrentUser, topic: string): Promise<string[]> {
  const rows = await all<{ result: string }>(
    db,
    `SELECT result FROM ai_generation_jobs WHERE user_id = ? AND kind = 'set' AND result IS NOT NULL AND lower(prompt) LIKE ?
      ORDER BY created_at DESC LIMIT 10`,
    user.id,
    `%${topic.trim().toLowerCase()}%`,
  );
  const words: string[] = [];
  for (const row of rows) {
    for (const entry of json<any>(row.result, {}).items ?? []) {
      const word = String(entry.pt ?? '').trim();
      if (word && !words.includes(word)) words.push(word);
    }
  }
  return words;
}

function proposal(entry: any) {
  const [pt, article] = splitArticle(String(entry.pt ?? ''), entry.article ?? null);
  return {
    pt,
    pl: String(entry.pl ?? '').trim(),
    type: entry.type ?? 'word',
    part_of_speech: entry.part_of_speech ?? null,
    article,
    gender: entry.gender ?? null,
    plural: entry.plural ?? null,
    cefr_level: entry.cefr_level ?? 'A1',
    notes: entry.notes ?? null,
    example_pt: entry.example_pt ?? null,
    example_pl: entry.example_pl ?? null,
    reply_pt: entry.reply_pt ?? null,
    reply_pl: entry.reply_pl ?? null,
  };
}

aiRoutes.post('/generate', async (c) => {
  await costsMoney(c);
  const user = c.get('user');
  const body = parse<any>(
    {
      topic: { t: 'str', min: 3, max: 300 },
      count: { t: 'int', ge: 1, def: 15 },
      level: { t: 'str', pattern: /^(A1|A2|B1|B2|C1)$/, def: 'A2' },
    },
    await jsonBody(c.req.raw),
  );
  const count = Math.min(body.count, config(c.env).aiMaxItemsPerSet);
  let result;
  try {
    result = await ai.generateSet(c.env, user, body.topic, count, body.level, await knownWords(c.env.DB, user, body.topic));
  } catch (exc) {
    fail(exc);
  }
  const existing = new Set((await all<{ p: string }>(c.env.DB, 'SELECT lower(pt) AS p FROM items')).map((r) => r.p));
  const proposals = [];
  let skipped = 0;
  const seen = new Set<string>();
  for (const entry of result.data.items ?? []) {
    const p = proposal(entry);
    const key = p.pt.trim().toLowerCase();
    if (seen.has(key) || existing.has(key)) {
      skipped += 1;
      continue;
    }
    seen.add(key);
    proposals.push({ ...p, reply_pt: null, reply_pl: null });
  }
  return c.json({
    job_id: result.job.id,
    deck_name: String(result.data.deck_name ?? '').slice(0, 120),
    proposals,
    skipped_duplicates: skipped,
    cost_usd: result.job.cost_usd,
  });
});

function jobId(raw: string) {
  if (!isUuid(raw)) throw notFound('AI_JOB_NOT_FOUND', 'Nie ma takiego zestawu.');
  return normalizeUuid(raw);
}

aiRoutes.get('/jobs/:id', async (c) => {
  const user = c.get('user');
  const job = await first<any>(c.env.DB, 'SELECT * FROM ai_generation_jobs WHERE id = ?', jobId(c.req.param('id')));
  if (!job || job.user_id !== user.id || job.kind !== 'set' || !job.result) throw notFound('AI_JOB_NOT_FOUND', 'Nie ma takiego zestawu.');
  const result = json<any>(job.result, {});
  return c.json({
    job_id: job.id,
    deck_name: String(result.deck_name ?? 'Zestaw AI').slice(0, 120),
    proposals: (result.items ?? []).map(proposal),
    skipped_duplicates: 0,
    cost_usd: Number(job.cost_usd),
  });
});

aiRoutes.post('/jobs/:id/accept', async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const id = jobId(c.req.param('id'));
  const ProposalIn = {
    pt: { t: 'str' as const },
    pl: { t: 'str' as const },
    type: { t: 'str' as const },
    part_of_speech: { t: 'str' as const, opt: true, nullable: true },
    article: { t: 'str' as const, opt: true, nullable: true },
    gender: { t: 'str' as const, opt: true, nullable: true },
    plural: { t: 'str' as const, opt: true, nullable: true },
    cefr_level: { t: 'str' as const },
    notes: { t: 'str' as const, opt: true, nullable: true },
    example_pt: { t: 'str' as const, opt: true, nullable: true },
    example_pl: { t: 'str' as const, opt: true, nullable: true },
    reply_pt: { t: 'str' as const, opt: true, nullable: true },
    reply_pl: { t: 'str' as const, opt: true, nullable: true },
  };
  const body = parse<any>(
    {
      deck_name: { t: 'str', max: 120, opt: true, nullable: true },
      deck_id: { t: 'uuid', opt: true, nullable: true },
      items: { t: 'list', min: 1, of: { t: 'obj', shape: ProposalIn } },
    },
    await jsonBody(c.req.raw),
  );
  const job = await first<any>(db, 'SELECT * FROM ai_generation_jobs WHERE id = ?', id);
  if (!job || job.user_id !== user.id || job.kind !== 'set') throw notFound('AI_JOB_NOT_FOUND', 'Nie ma takiego zestawu.');

  let deck;
  if (body.deck_id) {
    const row = await first(db, 'SELECT * FROM decks WHERE id = ?', body.deck_id);
    deck = row ? deckFromRow(row) : null;
    if (!deck || (deck.owner_id !== user.id && !deck.is_shared)) throw notFound('DECK_NOT_FOUND', 'Nie ma takiej talii.');
  } else {
    const name = (body.deck_name || 'Zestaw AI').trim().slice(0, 120);
    if (!name) throw badRequest('DECK_NAME_REQUIRED', 'Talia musi mieć nazwę.');
    const slug = slugify(name, user.id);
    const row = await first(db, 'SELECT * FROM decks WHERE slug = ?', slug);
    if (row) deck = deckFromRow(row);
    else {
      deck = {
        id: uuid(), slug, name, description: 'Zestaw wygenerowany i zatwierdzony w przeglądzie.', cefr_level: null,
        icon: '✨', is_shared: false, owner_id: user.id, position: 100, created_at: iso(),
      };
      await insertDeck(db, deck);
    }
  }
  const existingItems = new Map(
    (await all<{ id: string; pt: string; pl: string }>(db, 'SELECT id, pt, pl FROM items')).map((r) => [`${r.pt}\u0000${r.pl}`, r.id]),
  );
  const linked = new Set((await all<{ item_id: string }>(db, 'SELECT item_id FROM deck_items WHERE deck_id = ?', deck.id)).map((r) => r.item_id));
  let position = await nextPosition(db, deck.id);
  const created: string[] = [];
  let skipped = 0;
  const now = iso();
  const writes: D1PreparedStatement[] = [];
  for (const entry of body.items) {
    const [pt, article] = splitArticle(entry.pt, entry.article);
    const pl = entry.pl.trim();
    if (!pt || !pl) {
      skipped += 1;
      continue;
    }
    const key = `${pt}\u0000${pl}`;
    let itemId = existingItems.get(key);
    if (!itemId) {
      itemId = uuid();
      existingItems.set(key, itemId);
      writes.push(
        db.prepare(
          `INSERT INTO items (id, pt, pl, type, article, gender, part_of_speech, plural, cefr_level, notes, reply_pt, reply_pl, source, verified, created_by, created_at)
           VALUES (?, ?, ?, 'word', ?, ?, ?, ?, ?, ?, ?, ?, 'ai', 1, ?, ?)`,
        ).bind(itemId, pt, pl, article, entry.gender ?? null, entry.part_of_speech ?? null, entry.plural ?? null, entry.cefr_level,
          entry.notes ?? null, entry.reply_pt || null, entry.reply_pl || null, user.id, now),
      );
      if (entry.example_pt && entry.example_pl) {
        writes.push(
          db.prepare("INSERT INTO examples (id, item_id, pt, pl, source, created_at) VALUES (?, ?, ?, ?, 'ai', ?)")
            .bind(uuid(), itemId, entry.example_pt.trim(), entry.example_pl.trim(), now),
        );
      }
      created.push(itemId);
    } else skipped += 1;
    if (!linked.has(itemId)) {
      linked.add(itemId);
      writes.push(db.prepare('INSERT INTO deck_items (deck_id, item_id, position) VALUES (?, ?, ?)').bind(deck.id, itemId, position));
      position += 1;
    }
  }
  writes.push(db.prepare("UPDATE ai_generation_jobs SET status = 'accepted', deck_id = ? WHERE id = ?").bind(deck.id, id));
  await db.batch(writes);
  if (created.length) {
    c.executionCtx.waitUntil(synthesizeForItems(c.env, created, user.settings.tts_voice).catch((e) => logError('Dogrywanie nagrań', e)));
  }
  return c.json({
    deck_id: deck.id,
    deck_name: deck.name,
    created: created.length,
    skipped_duplicates: skipped,
    audio_queued: tts.isConfigured(c.env) ? created.length : 0,
  });
});

async function itemOr404(db: D1Database, raw: string): Promise<Item> {
  const item = isUuid(raw) ? await loadItem(db, normalizeUuid(raw)) : null;
  if (!item) throw notFound('ITEM_NOT_FOUND', 'Nie ma takiej pozycji.');
  return item;
}

aiRoutes.post('/explain', async (c) => {
  await costsMoney(c);
  const body = parse<any>(
    { item_id: { t: 'uuid' }, user_answer: { t: 'str', min: 1, max: 300 }, expected: { t: 'str', max: 300, opt: true, nullable: true } },
    await jsonBody(c.req.raw),
  );
  const item = await itemOr404(c.env.DB, body.item_id);
  const expected = (body.expected || displayPt(item)).trim();
  try {
    const { payload, cached } = await ai.explainMistake(c.env, c.get('user'), item, body.user_answer.trim(), expected);
    return c.json({ ...payload, cached });
  } catch (exc) {
    fail(exc);
  }
});

aiRoutes.post('/grade-translation', async (c) => {
  await costsMoney(c);
  const body = parse<any>(
    {
      item_id: { t: 'uuid', opt: true, nullable: true },
      prompt_pl: { t: 'str', max: 400, opt: true, nullable: true },
      expected_pt: { t: 'str', max: 400, opt: true, nullable: true },
      user_answer: { t: 'str', min: 1, max: 400 },
    },
    await jsonBody(c.req.raw),
  );
  let promptPl = (body.prompt_pl ?? '').trim();
  let expectedPt = (body.expected_pt ?? '').trim();
  if (body.item_id) {
    const item = await itemOr404(c.env.DB, body.item_id);
    const example = item.examples[0];
    promptPl = promptPl || (example ? example.pl : item.pl);
    expectedPt = expectedPt || (example ? example.pt : displayPt(item));
  }
  if (!promptPl || !expectedPt) throw badRequest('GRADE_INPUT_MISSING', 'Brakuje zdania do oceny.');
  try {
    const { payload, cached } = await ai.gradeTranslation(c.env, c.get('user'), promptPl, expectedPt, body.user_answer.trim());
    return c.json({ ...payload, cached });
  } catch (exc) {
    fail(exc);
  }
});

aiRoutes.post('/examples', async (c) => {
  await costsMoney(c);
  const body = parse<any>({ item_id: { t: 'uuid' }, count: { t: 'int', ge: 1, le: 3, def: 2 } }, await jsonBody(c.req.raw));
  const item = await itemOr404(c.env.DB, body.item_id);
  try {
    const { examples, cached } = await ai.makeExamples(c.env, c.get('user'), item, body.count);
    return c.json({ item_id: item.id, examples: examples.map((e) => ({ pt: e.pt, pl: e.pl })), cached });
  } catch (exc) {
    fail(exc);
  }
});

aiRoutes.post('/examples/accept', async (c) => {
  const user = c.get('user');
  const body = parse<any>(
    { item_id: { t: 'uuid' }, pt: { t: 'str', min: 1, max: 400 }, pl: { t: 'str', min: 1, max: 400 } },
    await jsonBody(c.req.raw),
  );
  const item = await itemOr404(c.env.DB, body.item_id);
  await run(c.env.DB, "INSERT INTO examples (id, item_id, pt, pl, source, created_at) VALUES (?, ?, ?, ?, 'ai', ?)", uuid(), item.id,
    body.pt.trim(), body.pl.trim(), iso());
  c.executionCtx.waitUntil(synthesizeForItems(c.env, [item.id], user.settings.tts_voice).catch((e) => logError('Dogrywanie nagrań', e)));
  return c.json({ item_id: item.id, ok: true }, 201);
});

const squash = (text: string) => text.split(/\s+/).filter(Boolean).join(' ');

aiRoutes.post('/breakdown', async (c) => {
  await rateLimit(c, 'breakdown', 60, 3600, 'AI_RATE_LIMITED');
  const body = parse<any>({ item_id: { t: 'uuid' }, text: { t: 'str', min: 1, max: 300 } }, await jsonBody(c.req.raw));
  const item = await itemOr404(c.env.DB, body.item_id);
  const text = squash(body.text);
  const known = new Map<string, string | null>();
  const add = (pt: string | null, pl: string | null) => {
    if (pt && pt.trim()) {
      const key = squash(pt).toLowerCase();
      if (!known.has(key)) known.set(key, pl);
    }
  };
  add(displayPt(item), item.pl);
  add(item.pt, item.pl);
  add(item.reply_pt, item.reply_pl);
  for (const ex of item.examples) add(ex.pt, ex.pl);
  if (!known.has(text.toLowerCase())) throw badRequest('BREAKDOWN_TEXT_UNKNOWN', 'Ten tekst nie należy do tej pozycji.');
  try {
    const { payload, cached } = await ai.breakdown(c.env, c.get('user'), text, known.get(text.toLowerCase()) ?? null);
    return c.json({ text, literal: payload.literal, words: payload.words, cached });
  } catch (exc) {
    fail(exc);
  }
});
