/**
 * Sprawdzanie wymowy: co zrozumiał rozpoznawacz mowy, porównane ze zdaniem,
 * które miało paść.
 *
 * To nie jest ocena akcentu. Rozpoznawacz mówi tylko, jakie słowa usłyszał —
 * jeśli zrozumiał słowo, zrozumie je też człowiek. Celowo nie dostaje
 * oczekiwanego zdania jako podpowiedzi: dopisywałby sobie to, czego nie było.
 */
import type { Env } from '../env';

export const MODEL = '@cf/openai/whisper-large-v3-turbo';
/** WAV 16 kHz mono 16-bit: 32 kB na sekundę, więc to około 30 s. */
export const MAX_AUDIO_BYTES = 1_000_000;

/** Rozpoznawacz pisze liczby cyframi, a „1” i „2” mają po portugalsku dwa rodzaje. */
const FEMININE: Record<string, string> = { um: 'uma', dois: 'duas' };
const DIGITS: Record<string, string> = {
  '0': 'zero', '1': 'um', '2': 'dois', '3': 'três', '4': 'quatro', '5': 'cinco', '6': 'seis', '7': 'sete', '8': 'oito',
  '9': 'nove', '10': 'dez', '11': 'onze', '12': 'doze', '15': 'quinze', '20': 'vinte', '30': 'trinta', '40': 'quarenta',
};
const strip = (word: string) => word.normalize('NFD').replace(/\p{M}/gu, '');

export interface SpokenWord {
  text: string;
  state: 'ok' | 'close' | 'missing';
}

/** Słowa do porównania; łącznik dzieli, bo „guarda chuva” brzmi tak samo. */
function tokens(text: string): { text: string; key: string; digit: boolean }[] {
  const spelled = text.replace(/\+/g, ' mais ').replace(/=/g, ' são ');
  return (spelled.match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).map((t) => {
    const lower = t.toLowerCase();
    return { text: t, key: strip(DIGITS[lower] ?? lower), digit: lower in DIGITS };
  });
}

function distance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = row;
  }
  return prev[b.length];
}

/** 0 — to samo, 1 — podobne (jedna głoska, przy długich dwie), 3 — inne słowo. */
function mismatch(a: string, b: string): number {
  if (a === b) return 0;
  const longest = Math.max(a.length, b.length);
  if (longest < 3) return 3;
  return distance(a, b) <= (longest >= 7 ? 2 : 1) ? 1 : 3;
}

/** Dopasowuje usłyszane słowa do oczekiwanych z zachowaniem kolejności. */
export function compare(expected: string, heard: string): { words: SpokenWord[]; score: number } {
  const want = tokens(expected);
  const got = tokens(heard);
  const GAP = 2;
  const wordCost = (w: { key: string }, g: { key: string; digit: boolean }) =>
    g.digit && FEMININE[g.key] === w.key ? 0 : mismatch(w.key, g.key);
  const cost: number[][] = Array.from({ length: want.length + 1 }, () => new Array<number>(got.length + 1).fill(0));
  for (let i = 0; i <= want.length; i++) cost[i][0] = i * GAP;
  for (let j = 0; j <= got.length; j++) cost[0][j] = j * GAP;
  for (let i = 1; i <= want.length; i++) {
    for (let j = 1; j <= got.length; j++) {
      cost[i][j] = Math.min(
        cost[i - 1][j - 1] + wordCost(want[i - 1], got[j - 1]),
        cost[i - 1][j] + GAP,
        cost[i][j - 1] + GAP,
      );
    }
  }
  const states: SpokenWord['state'][] = new Array(want.length).fill('missing');
  let i = want.length;
  let j = got.length;
  while (i > 0 && j > 0) {
    const m = wordCost(want[i - 1], got[j - 1]);
    if (cost[i][j] === cost[i - 1][j - 1] + m) {
      states[i - 1] = m === 0 ? 'ok' : m === 1 ? 'close' : 'missing';
      i -= 1;
      j -= 1;
    } else if (cost[i][j] === cost[i - 1][j] + GAP) i -= 1;
    else j -= 1;
  }
  const words = want.map((w, n) => ({ text: w.text, state: states[n] }));
  const points = words.reduce((sum, w) => sum + (w.state === 'ok' ? 1 : w.state === 'close' ? 0.6 : 0), 0);
  return { words, score: words.length ? Math.round((points / words.length) * 100) : 0 };
}

export function toBase64(bytes: Uint8Array): string {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(bin);
}

export async function transcribe(env: Env, audio: Uint8Array): Promise<string> {
  const result = await env.AI.run(MODEL, {
    audio: toBase64(audio),
    language: 'pt',
    task: 'transcribe',
    vad_filter: true,
    condition_on_previous_text: false,
  });
  return String(result.text ?? '').trim();
}
