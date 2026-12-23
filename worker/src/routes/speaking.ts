/** „Mów na głos” — jak app/routers/speaking.py. */
import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { all, first, iso } from '../db';
import { rateLimit, requireUser } from '../auth';
import { ApiError, badRequest } from '../http';
import { logError } from '../log';
import { jsonBody, parse } from '../validate';
import { loadCatalog } from '../services/catalog';
import * as speaking from '../services/speaking';
import * as pronunciation from '../services/pronunciation';
import * as tts from '../services/tts';
import * as motivation from '../services/motivation';
import { localDay } from '../services/stats';

export const speakingRoutes = new Hono<AppEnv>();
speakingRoutes.use('*', requireUser);

speakingRoutes.get('/drill', async (c) => {
  const user = c.get('user');
  const q = parse<any>({ count: { t: 'int', ge: 3, le: 30, def: 12 } }, c.req.query(), 'query');
  const catalog = await loadCatalog(c.env.DB);
  const words = await speaking.startedWords(c.env.DB, catalog, user.id);
  const drills = speaking.buildDrills(catalog, words, q.count);
  const voice = user.settings.tts_voice;
  const missing = await speaking.attachAudio(c.env.DB, drills, voice);
  if (missing.length && tts.isConfigured(c.env)) {
    try {
      if (await tts.speakMany(c.env, missing, voice)) await speaking.attachAudio(c.env.DB, drills, voice);
    } catch (exc) {
      if (!(exc instanceof tts.TTSError)) throw exc;
    }
  }
  return c.json({ drills, known_words: words.length });
});

speakingRoutes.post('/rounds', async (c) => {
  const user = c.get('user');
  const body = parse<any>(
    {
      id: { t: 'uuid' },
      good: { t: 'int', ge: 0, le: 60 },
      almost: { t: 'int', ge: 0, le: 60 },
      bad: { t: 'int', ge: 0, le: 60 },
    },
    await jsonBody(c.req.raw),
  );
  const gained = motivation.speakingXp(body.good, body.almost, body.bad);
  const existing = await first<{ user_id: string }>(c.env.DB, 'SELECT user_id FROM speaking_rounds WHERE id = ?', body.id);
  if (!existing) {
    await c.env.DB.prepare('INSERT OR IGNORE INTO speaking_rounds (id, user_id, date, good, almost, bad, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(body.id, user.id, localDay(user, Date.now()), body.good, body.almost, body.bad, iso())
      .run();
  } else if (existing.user_id !== user.id) {
    return c.json({ xp_gained: 0 });
  }
  return c.json({ xp_gained: gained });
});

/** Zdania do powtarzania za lektorem: przykłady ze słów, które uczeń zaczął. */
speakingRoutes.get('/repeat', async (c) => {
  const user = c.get('user');
  const q = parse<any>({ count: { t: 'int', ge: 3, le: 20, def: 8 } }, c.req.query(), 'query');
  // Krótkie zdania: dłuższych nie da się powtórzyć z pamięci po jednym słuchaniu.
  const rows = await all<{ pt: string; pl: string }>(
    c.env.DB,
    `SELECT e.pt, e.pl FROM examples e JOIN items i ON i.id = e.item_id
       LEFT JOIN user_item_state s ON s.item_id = i.id AND s.user_id = ? AND s.direction = 'recognition'
      WHERE i.type = 'word' AND i.verified = 1 AND length(e.pt) BETWEEN 8 AND 60
        AND (s.item_id IS NOT NULL OR i.cefr_level = 'A1')
      GROUP BY e.pt ORDER BY (s.item_id IS NULL), random() LIMIT ?`,
    user.id,
    q.count,
  );
  const voice = user.settings.tts_voice;
  const keys = await Promise.all(rows.map((r) => tts.cacheKey(r.pt, voice, 1.0)));
  let have = await tts.existingKeys(c.env.DB, keys);
  const missing = rows.filter((_, i) => !have.has(keys[i])).map((r) => r.pt);
  if (missing.length && tts.isConfigured(c.env)) {
    try {
      if (await tts.speakMany(c.env, missing, voice)) have = await tts.existingKeys(c.env.DB, keys);
    } catch (exc) {
      if (!(exc instanceof tts.TTSError)) throw exc;
      logError('Nagrania do powtarzania nie powstały', exc);
    }
  }
  return c.json({ sentences: rows.map((r, i) => ({ ...r, audio: have.has(keys[i]) ? tts.audioUrl(keys[i]) : null })) });
});

/** Nagranie ucznia (WAV) i zdanie, które miało paść. Nagranie nie jest nigdzie zapisywane. */
speakingRoutes.post('/check', async (c) => {
  await rateLimit(c, 'speech', 300, 3600, 'SPEECH_RATE_LIMITED');
  const q = parse<any>({ text: { t: 'str', min: 1, max: 300 } }, c.req.query(), 'query');
  const tooBig = () => new ApiError(413, 'AUDIO_TOO_LARGE', 'Nagranie jest za długie. Mów najwyżej pół minuty.');
  if (Number(c.req.header('content-length') ?? 0) > pronunciation.MAX_AUDIO_BYTES) throw tooBig();
  const audio = new Uint8Array(await c.req.arrayBuffer());
  if (audio.length > pronunciation.MAX_AUDIO_BYTES) throw tooBig();
  if (audio.length < 1000) throw badRequest('AUDIO_EMPTY', 'Nagranie jest puste.');
  let heard: string;
  try {
    heard = await pronunciation.transcribe(c.env, audio);
  } catch (exc) {
    logError('Rozpoznawanie mowy nie odpowiedziało', exc);
    throw new ApiError(502, 'SPEECH_FAILED', 'Nie udało się teraz sprawdzić nagrania.');
  }
  return c.json({ heard, ...pronunciation.compare(q.text, heard) });
});
