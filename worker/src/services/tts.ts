/**
 * Synteza mowy (Google Cloud TTS) — jak app/services/tts.py, z jedną zmianą:
 * bajty nagrań leżą w R2 (`audio/<klucz>.mp3`), a w D1 zostają metadane
 * potrzebne do liczników i do sprawdzania, co już jest.
 *
 * Każde nagranie powstaje raz (klucz to sha256 tekstu, głosu i tempa), tylko
 * portugalski europejski (głos `pt-PT-…`) i twardy limit znaków na miesiąc.
 */
import { config, type Env } from '../env';
import { all, first, iso, uuid } from '../db';
import { monthStartIso } from '../time';
import { pyRound } from './fsrs';

export const GOOGLE_ENDPOINT = 'https://texttospeech.googleapis.com/v1/text:synthesize';
const GOOGLE_VOICES_ENDPOINT = 'https://texttospeech.googleapis.com/v1/voices';
export const REQUIRED_LOCALE = 'pt-PT';
export const MAX_CHARS = 400;

export class TTSError extends Error {}
export class TTSNotConfigured extends TTSError {}
export class TTSLimitReached extends TTSError {}

export const isConfigured = (env: Env) => Boolean(env.GOOGLE_TTS_API_KEY);
export const normalizeText = (text: string) => text.split(/\s+/).filter(Boolean).join(' ');

const enc = new TextEncoder();
async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Python: f"{float(speed):.2f}" */
const speedLabel = (speed: number) => (pyRound(speed * 100) / 100).toFixed(2);

export const cacheKey = (text: string, voice: string, speed: number) =>
  sha256Hex(`${normalizeText(text)}|${voice}|${speedLabel(speed)}`);

export const audioUrl = (key: string) => `/api/audio/${key}.mp3`;
export const r2Key = (key: string) => `audio/${key}.mp3`;

/** Które z tych nagrań już istnieją — jedno zapytanie zamiast N. */
export async function existingKeys(db: D1Database, keys: string[]): Promise<Set<string>> {
  if (!keys.length) return new Set();
  const rows = await all<{ cache_key: string }>(
    db,
    'SELECT cache_key FROM audio_assets WHERE cache_key IN (SELECT value FROM json_each(?))',
    JSON.stringify([...new Set(keys)]),
  );
  return new Set(rows.map((r) => r.cache_key));
}

export async function charsThisMonth(db: D1Database, now = Date.now()): Promise<number> {
  const row = await first<{ n: number }>(
    db,
    'SELECT coalesce(sum(char_count), 0) AS n FROM audio_assets WHERE created_at >= ?',
    monthStartIso(now),
  );
  return Number(row?.n ?? 0);
}

export async function usage(env: Env) {
  const used = await charsThisMonth(env.DB);
  const limit = config(env).ttsMonthlyCharLimit;
  const row = await first<{ n: number; size: number }>(env.DB, 'SELECT count(id) AS n, coalesce(sum(size), 0) AS size FROM audio_assets');
  return {
    configured: isConfigured(env),
    chars_this_month: used,
    monthly_limit: limit,
    remaining: Math.max(limit - used, 0),
    clips_stored: Number(row?.n ?? 0),
    bytes_stored: Number(row?.size ?? 0),
  };
}

const shapeable = (voice: string) => !voice.toLowerCase().includes('chirp');

function qualityOf(name: string): string {
  const lowered = name.toLowerCase();
  for (const marker of ['chirp', 'neural', 'studio', 'wavenet', 'polyglot']) if (lowered.includes(marker)) return marker;
  return 'standard';
}

async function googleMessage(response: Response): Promise<string> {
  let detail = '';
  try {
    detail = ((await response.json()) as any)?.error?.message ?? '';
  } catch {
    /* brak JSON-a */
  }
  if (response.status === 401 || response.status === 403) return `Klucz API został odrzucony przez Google. ${detail}`.trim();
  return `Synteza nie powiodła się (HTTP ${response.status}). ${detail}`.trim();
}

async function googleRequest(env: Env, text: string, voice: string, audioConfig: Record<string, unknown>) {
  try {
    return await fetch(`${GOOGLE_ENDPOINT}?key=${encodeURIComponent(env.GOOGLE_TTS_API_KEY ?? '')}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ input: { text }, voice: { languageCode: REQUIRED_LOCALE, name: voice }, audioConfig }),
    });
  } catch (exc) {
    throw new TTSError(`Nie udało się połączyć z syntezatorem mowy: ${exc}`);
  }
}

export interface Spoken {
  data: Uint8Array;
  mime: string;
  charCount: number;
}

export async function synthesize(env: Env, text: string, voice: string, speed: number): Promise<Spoken> {
  if (!isConfigured(env)) {
    throw new TTSNotConfigured('Synteza mowy nie jest skonfigurowana — brakuje zmiennej GOOGLE_TTS_API_KEY.');
  }
  const slower = Math.abs(speed - 1.0) > 0.001;
  const cfg: Record<string, unknown> = { audioEncoding: 'MP3' };
  if (slower) cfg.speakingRate = Math.round(speed * 100) / 100;
  if (shapeable(voice)) cfg.effectsProfileId = ['handset-class-device'];
  let response = await googleRequest(env, text, voice, cfg);
  if (response.status === 400 && Object.keys(cfg).length > 1) {
    const retry = await googleRequest(env, text, voice, { audioEncoding: 'MP3' });
    if (retry.status === 200) {
      if (slower) throw new TTSError(`Głos ${voice} nie obsługuje zmiany tempa, więc wolniejsza wersja nie powstanie.`);
      response = retry;
    }
  }
  if (response.status !== 200) throw new TTSError(await googleMessage(response));
  const content = ((await response.json()) as any)?.audioContent;
  if (!content) throw new TTSError('Syntezator zwrócił pustą odpowiedź.');
  const bin = atob(content);
  const data = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return { data, mime: 'audio/mpeg', charCount: Array.from(text).length };
}

export async function voices(env: Env) {
  let response: Response;
  try {
    response = await fetch(
      `${GOOGLE_VOICES_ENDPOINT}?key=${encodeURIComponent(env.GOOGLE_TTS_API_KEY ?? '')}&languageCode=${REQUIRED_LOCALE}`,
    );
  } catch (exc) {
    throw new TTSError(`Nie udało się pobrać listy głosów: ${exc}`);
  }
  if (response.status !== 200) throw new TTSError(await googleMessage(response));
  const found: { name: string; gender: string | null; quality: string }[] = [];
  for (const voice of (((await response.json()) as any)?.voices ?? []) as any[]) {
    const name: string = voice?.name ?? '';
    if (!name.startsWith(REQUIRED_LOCALE)) continue;
    found.push({ name, gender: String(voice?.ssmlGender ?? '').toLowerCase() || null, quality: qualityOf(name) });
  }
  return found.sort((a, b) => {
    const qa = a.quality === 'standard' ? 1 : 0;
    const qb = b.quality === 'standard' ? 1 : 0;
    return qa - qb || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  });
}

async function store(env: Env, key: string, text: string, voice: string, speed: number, spoken: Spoken) {
  await env.AUDIO.put(r2Key(key), spoken.data, { httpMetadata: { contentType: spoken.mime } });
  await env.DB.prepare(
    `INSERT OR IGNORE INTO audio_assets (id, cache_key, text, voice, speed, mime, size, provider, char_count, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'google', ?, ?)`,
  )
    .bind(uuid(), key, text, voice, speed, spoken.mime, spoken.data.length, spoken.charCount, iso())
    .run();
}

/** Nagranie dla tekstu — tworzone tylko, gdy jeszcze go nie ma. */
export async function speak(env: Env, text: string, voice: string | null, speed = 1.0): Promise<{ key: string; created: boolean }> {
  const clean = normalizeText(text);
  if (!clean) throw new TTSError('Pusty tekst nie ma jak zabrzmieć.');
  if (Array.from(clean).length > MAX_CHARS) throw new TTSError(`Tekst jest dłuższy niż ${MAX_CHARS} znaków.`);
  const v = voice || config(env).ttsVoiceDefault;
  if (!v.startsWith(REQUIRED_LOCALE)) {
    throw new TTSError(
      `Głos ${v} nie jest głosem portugalskim europejskim (oczekiwana nazwa zaczyna się od ${REQUIRED_LOCALE}-).`,
    );
  }
  const key = await cacheKey(clean, v, speed);
  const found = await first(env.DB, 'SELECT id FROM audio_assets WHERE cache_key = ?', key);
  if (found) return { key, created: false };
  if ((await charsThisMonth(env.DB)) + Array.from(clean).length > config(env).ttsMonthlyCharLimit) {
    throw new TTSLimitReached('Miesięczny limit syntezy mowy został wyczerpany. Nagrania już zapisane działają dalej.');
  }
  const spoken = await synthesize(env, clean, v, speed);
  await store(env, key, clean, v, speed, spoken);
  return { key, created: true };
}

/** Nagrywa brakujące z listy od razu, równolegle; zwraca, ile nagrało. */
export async function speakMany(env: Env, texts: string[], voice: string, speed = 1.0, workers = 6): Promise<number> {
  if (!voice.startsWith(REQUIRED_LOCALE)) throw new TTSError(`Głos ${voice} nie jest głosem portugalskim europejskim.`);
  const wanted = new Map<string, string>();
  for (const text of texts) {
    const clean = normalizeText(text);
    if (clean && Array.from(clean).length <= MAX_CHARS) {
      const key = await cacheKey(clean, voice, speed);
      if (!wanted.has(key)) wanted.set(key, clean);
    }
  }
  const have = await existingKeys(env.DB, [...wanted.keys()]);
  const missing = [...wanted].filter(([key]) => !have.has(key));
  if (!missing.length) return 0;
  const total = missing.reduce((sum, [, text]) => sum + Array.from(text).length, 0);
  if ((await charsThisMonth(env.DB)) + total > config(env).ttsMonthlyCharLimit) return 0;
  if (!isConfigured(env)) throw new TTSNotConfigured('Synteza mowy nie jest skonfigurowana — brakuje zmiennej GOOGLE_TTS_API_KEY.');

  let made = 0;
  const queue = [...missing];
  const runOne = async () => {
    while (queue.length) {
      const [key, text] = queue.shift()!;
      try {
        const spoken = await synthesize(env, text, voice, speed);
        await store(env, key, text, voice, speed, spoken);
        made += 1;
      } catch (exc) {
        if (!(exc instanceof TTSError)) throw exc;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(workers, missing.length)) }, runOne));
  return made;
}
