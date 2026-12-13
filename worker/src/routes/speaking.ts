/** „Mów na głos” — jak app/routers/speaking.py. */
import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { first, iso } from '../db';
import { requireUser } from '../auth';
import { jsonBody, parse } from '../validate';
import { loadCatalog } from '../services/catalog';
import * as speaking from '../services/speaking';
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
