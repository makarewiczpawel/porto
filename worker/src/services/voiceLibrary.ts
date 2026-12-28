/** Biblioteka nagrań: co powinno brzmieć, czego brakuje i dogrywanie — jak voice_library.py. */
import type { Env } from '../env';
import { all } from '../db';
import { type Item, displayPt, loadItems } from './catalog';
import * as tts from './tts';

export const SLOW_SPEED = 0.75;

/** Jedyna definicja tego, co w aplikacji brzmi. */
export function spokenTexts(item: Item): Record<string, string> {
  const texts: Record<string, string> = { pt: displayPt(item) };
  if (item.examples.length) texts.example = item.examples[0].pt;
  if (item.reply_pt) texts.reply = item.reply_pt;
  return texts;
}

export function textsWithSpeeds(item: Item): [string, number][] {
  const out: [string, number][] = [];
  for (const [slot, text] of Object.entries(spokenTexts(item))) {
    out.push([text, 1.0]);
    if (slot === 'pt') out.push([text, SLOW_SPEED]);
  }
  return out;
}

/** Adresy nagrań, które **już istnieją**, dla wielu pozycji jednym zapytaniem. */
export async function audioIndex(db: D1Database, items: Item[], voice: string, includeSlow = true) {
  const wanted = new Map<string, Record<string, string>>();
  const keys: string[] = [];
  for (const item of items) {
    const entry: Record<string, string> = {};
    for (const [slot, text] of Object.entries(spokenTexts(item))) {
      const key = await tts.cacheKey(text, voice, 1.0);
      entry[slot] = key;
      keys.push(key);
      if (includeSlow && slot === 'pt') {
        const slow = await tts.cacheKey(text, voice, SLOW_SPEED);
        entry.pt_slow = slow;
        keys.push(slow);
      }
    }
    wanted.set(item.id, entry);
  }
  const available = await tts.existingKeys(db, keys);
  const out = new Map<string, Record<string, string>>();
  for (const [itemId, slots] of wanted) {
    const urls: Record<string, string> = {};
    for (const [slot, key] of Object.entries(slots)) if (available.has(key)) urls[slot] = tts.audioUrl(key);
    out.set(itemId, urls);
  }
  return out;
}

async function plannedItems(db: D1Database): Promise<Item[]> {
  const ids = await all<{ id: string }>(db, "SELECT id FROM items WHERE verified = 1 AND type = 'word'");
  return loadItems(db, ids.map((r) => r.id));
}

export function planned(items: Item[]): [string, number][] {
  const wanted: [string, number][] = [];
  const seen = new Set<string>();
  for (const item of items) {
    for (const [text, speed] of textsWithSpeeds(item)) {
      const clean = tts.normalizeText(text);
      const tag = `${speed}|${clean}`;
      if (!clean || seen.has(tag)) continue;
      seen.add(tag);
      wanted.push([clean, speed]);
    }
  }
  return wanted;
}

async function missingFor(db: D1Database, voice: string) {
  const wanted = planned(await plannedItems(db));
  const keys = await Promise.all(wanted.map(([text, speed]) => tts.cacheKey(text, voice, speed)));
  const have = await tts.existingKeys(db, keys);
  return { wanted, missing: wanted.filter((_, i) => !have.has(keys[i])), present: keys.filter((k) => have.has(k)).length };
}

export async function coverage(db: D1Database, voice: string) {
  const { wanted, present } = await missingFor(db, voice);
  const missing = Math.max(wanted.length - present, 0);
  return { voice, planned: wanted.length, present, missing, complete: missing === 0 };
}

/** Dogrywa najwyżej `limit` brakujących nagrań i mówi, ile zostało. */
export async function synthesizeBatch(env: Env, voice: string, limit: number) {
  const { missing } = await missingFor(env.DB, voice);
  const remaining = missing.length;
  if (!remaining) return { done: 0, failed: 0, remaining: 0, error: null as string | null };
  if (!tts.isConfigured(env)) {
    throw new tts.TTSNotConfigured('Synteza mowy nie jest skonfigurowana — brakuje zmiennej GOOGLE_TTS_API_KEY.');
  }
  let done = 0;
  let failed = 0;
  let streak = 0;
  let error: string | null = null;
  // Porcja jak w dawnym backendzie (front woła w pętli aż do zera). Płatny
  // plan Workers pozwala na tysiące wywołań zewnętrznych w jednym żądaniu.
  for (const [text, speed] of missing.slice(0, limit)) {
    try {
      await tts.speak(env, text, voice, speed);
      done += 1;
      streak = 0;
    } catch (exc) {
      if (exc instanceof tts.TTSLimitReached) {
        error = exc.message;
        break;
      }
      if (!(exc instanceof tts.TTSError)) throw exc;
      failed += 1;
      streak += 1;
      if (streak >= 5) {
        error = exc.message;
        break;
      }
    }
  }
  return { done, failed, remaining: Math.max(remaining - done, 0), error };
}

export const TOP_UP_LIMIT = 90;

/** Dogrywa brakujące nagrania dla podanych pozycji — w tle, po odpowiedzi HTTP. */
export async function synthesizeForItems(env: Env, itemIds: string[], voice: string, limit = TOP_UP_LIMIT): Promise<number> {
  if (!itemIds.length || !tts.isConfigured(env)) return 0;
  const items = await loadItems(env.DB, [...new Set(itemIds)]);
  const pairs = items.flatMap(textsWithSpeeds);
  const bySpeed = new Map<number, string[]>();
  for (const [text, speed] of pairs) (bySpeed.get(speed) ?? bySpeed.set(speed, []).get(speed)!).push(text);
  let done = 0;
  for (const [speed, texts] of bySpeed) {
    if (done >= limit) break;
    try {
      done += await tts.speakMany(env, texts.slice(0, limit - done), voice, speed, 4);
    } catch (exc) {
      if (!(exc instanceof tts.TTSError)) throw exc;
      break;
    }
  }
  return done;
}

/** Ile nagrań najwyżej dogrywa jedno uruchomienie crona. */
const CRON_CLIPS = 120;

/**
 * Nagrania do słów, które ich jeszcze nie mają — głosami, których ktoś używa.
 * Bez tego nowe słowo przy pierwszym spotkaniu mówiłby głos wbudowany w telefon.
 */
export async function topUpLibrary(env: Env): Promise<number> {
  if (!tts.isConfigured(env)) return 0;
  const voices = await all<{ voice: string }>(env.DB, 'SELECT DISTINCT tts_voice AS voice FROM user_settings');
  let done = 0;
  for (const { voice } of voices) {
    if (done >= CRON_CLIPS) break;
    const result = await synthesizeBatch(env, voice, CRON_CLIPS - done);
    done += result.done;
    if (result.error) break;
  }
  return done;
}
