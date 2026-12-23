/** Czytanki: wbudowane i ułożone przez model ze słów ucznia. */
import { Hono } from 'hono';
import type { AppEnv, Ctx } from '../env';
import { all, first, iso, json, uuid } from '../db';
import { rateLimit, requireUser } from '../auth';
import { badRequest, notFound, tooMany, unprocessable } from '../http';
import { logError } from '../log';
import { isUuid, jsonBody, normalizeUuid, parse } from '../validate';
import { READINGS, type Reading } from '../data/readings';
import * as ai from '../services/ai';
import * as motivation from '../services/motivation';
import { localDay } from '../services/stats';
import * as tts from '../services/tts';

export const readingRoutes = new Hono<AppEnv>();
readingRoutes.use('*', requireUser);

function fail(exc: unknown): never {
  if (exc instanceof ai.AIBudgetReached) throw tooMany('AI_BUDGET', exc.message);
  if (exc instanceof ai.AINotConfigured) throw unprocessable('AI_NOT_CONFIGURED', exc.message);
  if (exc instanceof ai.AIError) throw unprocessable('AI_FAILED', exc.message);
  throw exc;
}

const wordCount = (r: Reading) => r.sentences.reduce((sum, s) => sum + ai.wordsIn(s.pt).length, 0);
const fromRow = (row: { id: string; payload: string }): Reading => ({ ...json<any>(row.payload, {}), id: row.id });

async function findReading(c: Ctx, id: string): Promise<Reading> {
  const builtin = READINGS.find((r) => r.id === id);
  if (builtin) return builtin;
  const row = isUuid(id)
    ? await first<{ id: string; payload: string }>(
        c.env.DB,
        'SELECT id, payload FROM readings WHERE id = ? AND user_id = ?',
        normalizeUuid(id),
        c.get('user').id,
      )
    : null;
  if (!row) throw notFound('READING_NOT_FOUND', 'Nie ma takiej czytanki.');
  return fromRow(row);
}

readingRoutes.get('/', async (c) => {
  const user = c.get('user');
  const [own, done] = await Promise.all([
    all<{ id: string; payload: string }>(c.env.DB, 'SELECT id, payload FROM readings WHERE user_id = ? ORDER BY created_at DESC LIMIT 50', user.id),
    all<{ reading_id: string; best: number }>(
      c.env.DB,
      'SELECT reading_id, max(correct) AS best FROM reading_rounds WHERE user_id = ? GROUP BY reading_id',
      user.id,
    ),
  ]);
  const best = new Map(done.map((r) => [r.reading_id, r.best]));
  const card = (r: Reading, mine: boolean) => ({
    id: r.id,
    title_pt: r.title_pt,
    title_pl: r.title_pl,
    level: r.level,
    scene: r.scene,
    words: wordCount(r),
    mine,
    done: best.has(r.id),
    correct: best.get(r.id) ?? null,
    questions: r.questions.length,
  });
  return c.json({ readings: [...own.map((row) => card(fromRow(row), true)), ...READINGS.map((r) => card(r, false))] });
});

/** Nowy tekst ze słów, które uczeń już zaczął. */
readingRoutes.post('/generate', async (c) => {
  await rateLimit(c, 'ai', 20, 3600, 'AI_RATE_LIMITED');
  const user = c.get('user');
  const body = parse<any>(
    { topic: { t: 'str', max: 200, def: '' }, level: { t: 'str', values: ['A1', 'A2', 'B1'], def: 'A1' } },
    await jsonBody(c.req.raw),
  );
  const known = await all<{ pt: string }>(
    c.env.DB,
    `SELECT i.pt FROM items i JOIN user_item_state s ON s.item_id = i.id
      WHERE s.user_id = ? AND s.direction = 'recognition' AND i.type = 'word' ORDER BY random() LIMIT 60`,
    user.id,
  );
  let reading: Omit<Reading, 'id'>;
  try {
    reading = await ai.writeReading(c.env, user, body.topic.trim(), body.level, known.map((r) => r.pt));
  } catch (exc) {
    fail(exc);
  }
  const id = uuid();
  await c.env.DB.prepare('INSERT INTO readings (id, user_id, level, payload, created_at) VALUES (?, ?, ?, ?, ?)')
    .bind(id, user.id, body.level, JSON.stringify(reading), iso())
    .run();
  return c.json({ id });
});

readingRoutes.get('/:id', async (c) => {
  const reading = await findReading(c, c.req.param('id'));
  const voice = c.get('user').settings.tts_voice;
  const texts = reading.sentences.map((s) => s.pt);
  const keys = await Promise.all(texts.map((text) => tts.cacheKey(text, voice, 1.0)));
  let have = await tts.existingKeys(c.env.DB, keys);
  const missing = texts.filter((_, i) => !have.has(keys[i]));
  if (missing.length && tts.isConfigured(c.env)) {
    try {
      if (await tts.speakMany(c.env, missing, voice)) have = await tts.existingKeys(c.env.DB, keys);
    } catch (exc) {
      if (!(exc instanceof tts.TTSError)) throw exc;
      logError('Nagrania do czytanki nie powstały', exc);
    }
  }
  return c.json({
    ...reading,
    words: wordCount(reading),
    sentences: reading.sentences.map((s, i) => ({ ...s, audio: have.has(keys[i]) ? tts.audioUrl(keys[i]) : null })),
  });
});

/** Rozbiór jednego zdania na słowa — ten sam co przy fiszkach, zapamiętany na stałe. */
readingRoutes.post('/:id/breakdown', async (c) => {
  await rateLimit(c, 'breakdown', 60, 3600, 'AI_RATE_LIMITED');
  const reading = await findReading(c, c.req.param('id'));
  const body = parse<any>({ text: { t: 'str', min: 1, max: 300 } }, await jsonBody(c.req.raw));
  const sentence = reading.sentences.find((s) => s.pt === body.text);
  if (!sentence) throw badRequest('BREAKDOWN_TEXT_UNKNOWN', 'Tego zdania nie ma w czytance.');
  try {
    const { payload, cached } = await ai.breakdown(c.env, c.get('user'), sentence.pt, sentence.pl);
    return c.json({ text: sentence.pt, literal: payload.literal, words: payload.words, cached });
  } catch (exc) {
    fail(exc);
  }
});

readingRoutes.post('/:id/done', async (c) => {
  const user = c.get('user');
  const reading = await findReading(c, c.req.param('id'));
  const total = reading.questions.length;
  const body = parse<any>({ correct: { t: 'int', ge: 0, le: total } }, await jsonBody(c.req.raw));
  const result = await c.env.DB.prepare(
    `INSERT OR IGNORE INTO reading_rounds (id, user_id, reading_id, date, correct, total, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(uuid(), user.id, reading.id, localDay(user, Date.now()), body.correct, total, iso())
    .run();
  const counted = result.meta.changes > 0;
  return c.json({ counted, xp_gained: counted ? motivation.readingXp(body.correct) : 0 });
});

readingRoutes.delete('/:id', async (c) => {
  const id = c.req.param('id');
  if (!isUuid(id)) throw notFound('READING_NOT_FOUND', 'Nie ma takiej czytanki.');
  await c.env.DB.prepare('DELETE FROM readings WHERE id = ? AND user_id = ?').bind(normalizeUuid(id), c.get('user').id).run();
  return c.body(null, 204);
});
