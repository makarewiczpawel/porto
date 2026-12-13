/** Wymowa: odtwarzanie z R2, synteza na żądanie i raport zużycia — jak app/routers/audio.py. */
import { Hono } from 'hono';
import type { AppEnv, Ctx } from '../env';
import { first } from '../db';
import { notFound, unprocessable } from '../http';
import { requireUser } from '../auth';
import { jsonBody, parse } from '../validate';
import * as tts from '../services/tts';
import * as voiceLibrary from '../services/voiceLibrary';

export const audio = new Hono<AppEnv>();

const CACHE_HEADER = 'public, max-age=31536000, immutable';
const SAMPLE_TEXT = 'Bom dia! Hoje não vou de comboio, prefiro passear pela cidade.';

function ttsFail(exc: unknown): never {
  if (exc instanceof tts.TTSNotConfigured) throw unprocessable('TTS_NOT_CONFIGURED', exc.message);
  if (exc instanceof tts.TTSLimitReached) throw unprocessable('TTS_LIMIT', exc.message);
  if (exc instanceof tts.TTSError) throw unprocessable('TTS_FAILED', exc.message);
  throw exc;
}

// Odtworzenie nagrania nie wymaga tokenu: <audio src> nie dokłada nagłówka,
// a adres to skrót treści słownikowej.
audio.get('/:file{[0-9a-f]{64}\\.mp3}', async (c) => {
  const key = c.req.param('file').slice(0, 64);
  const object = await c.env.AUDIO.get(tts.r2Key(key));
  if (!object) throw notFound('AUDIO_NOT_FOUND', 'Nie ma takiego nagrania.');
  return new Response(object.body, {
    headers: {
      'content-type': object.httpMetadata?.contentType ?? 'audio/mpeg',
      'cache-control': CACHE_HEADER,
      etag: `"${key}"`,
      'content-length': String(object.size),
    },
  });
});

audio.use('*', requireUser);

audio.get('/voices', async (c) => {
  if (!tts.isConfigured(c.env)) return c.json({ configured: false, voices: [] });
  try {
    return c.json({ configured: true, voices: await tts.voices(c.env) });
  } catch (exc) {
    ttsFail(exc);
  }
});

audio.get('/usage', async (c) => c.json(await tts.usage(c.env)));

audio.get('/coverage', async (c) => {
  const q = parse<any>({ voice: { t: 'str', max: 64, opt: true } }, c.req.query(), 'query');
  return c.json(await voiceLibrary.coverage(c.env.DB, q.voice || c.get('user').settings.tts_voice));
});

audio.post('/synthesize-missing', async (c) => {
  const body = parse<any>(
    { limit: { t: 'int', ge: 1, le: 200, def: 40 }, voice: { t: 'str', max: 64, opt: true, nullable: true } },
    await jsonBody(c.req.raw),
  );
  try {
    return c.json(await voiceLibrary.synthesizeBatch(c.env, body.voice || c.get('user').settings.tts_voice, body.limit));
  } catch (exc) {
    ttsFail(exc);
  }
});

async function speakOut(c: Ctx, text: string, voice: string, speed: number) {
  try {
    const { key, created } = await tts.speak(c.env, text, voice, speed);
    return c.json({ url: tts.audioUrl(key), cache_key: key, cached: !created });
  } catch (exc) {
    ttsFail(exc);
  }
}

audio.post('/sample', async (c) => {
  const q = parse<any>({ voice: { t: 'str', min: 1, max: 64 } }, c.req.query(), 'query');
  return speakOut(c, SAMPLE_TEXT, q.voice, 1.0);
});

audio.post('/speak', async (c) => {
  const body = parse<any>(
    {
      text: { t: 'str', min: 1, max: tts.MAX_CHARS },
      voice: { t: 'str', max: 64, opt: true, nullable: true },
      speed: { t: 'float', ge: 0.5, le: 2.0, def: 1.0 },
    },
    await jsonBody(c.req.raw),
  );
  return speakOut(c, body.text, body.voice || c.get('user').settings.tts_voice, body.speed);
});

audio.get('/lookup', async (c) => {
  const q = parse<any>(
    { text: { t: 'str', min: 1, max: tts.MAX_CHARS }, speed: { t: 'float', ge: 0.5, le: 2.0, def: 1.0 } },
    c.req.query(),
    'query',
  );
  const key = await tts.cacheKey(q.text, c.get('user').settings.tts_voice, q.speed);
  const found = await first(c.env.DB, 'SELECT id FROM audio_assets WHERE cache_key = ?', key);
  return c.json({ url: found ? tts.audioUrl(key) : null });
});
