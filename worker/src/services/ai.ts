/**
 * Wywołania modelu językowego — jak app/services/ai.py.
 *
 * Zamiast SDK idzie zwykły fetch do Messages API: ten sam model, te same
 * prompty systemowe i te same schematy wyjścia (`output_config.format`),
 * wygenerowane z modeli Pydantic dawnego backendu do aiSchemas.json.
 * Każde wywołanie zapisuje koszt, jest twardy budżet miesięczny i nic z
 * modelu nie trafia do słownika bez akceptacji człowieka.
 */
import { config, type CurrentUser, type Env } from '../env';
import { first, iso, json, uuid } from '../db';
import { monthStartIso } from '../time';
import { displayPt, type Item } from './catalog';
import schemas from './aiSchemas.json';

const MODEL_PRICES: Record<string, [number, number]> = {
  'claude-opus-5': [5.0, 25.0],
  'claude-opus-4-8': [5.0, 25.0],
  'claude-opus-4-7': [5.0, 25.0],
  'claude-opus-4-6': [5.0, 25.0],
  'claude-sonnet-5': [3.0, 15.0],
  'claude-sonnet-4-6': [3.0, 15.0],
  'claude-haiku-4-5': [1.0, 5.0],
  'claude-fable-5': [10.0, 50.0],
};
const FALLBACK_PRICE: [number, number] = [10.0, 50.0];
const MAX_TOKENS_SET = 16000;
const MAX_TOKENS_SHORT = 2000;
const MAX_TOKENS_BREAKDOWN = 4000;

export class AIError extends Error {}
export class AINotConfigured extends AIError {}
export class AIBudgetReached extends AIError {}
export class AIRefused extends AIError {}

export const isConfigured = (env: Env) => Boolean(env.ANTHROPIC_API_KEY);

type SchemaName = 'GeneratedSet' | 'Explanation' | 'TranslationGrade' | 'ExampleSet' | 'PhraseBreakdown' | 'ReadingText';
const SYSTEMS = (schemas as any)._systems as Record<string, string>;

export function costOf(model: string, inputTokens: number, outputTokens: number): number {
  const [pin, pout] = MODEL_PRICES[model] ?? FALLBACK_PRICE;
  return Number(((inputTokens * pin + outputTokens * pout) / 1_000_000).toFixed(6));
}

async function spendThisMonth(db: D1Database, now = Date.now()): Promise<number> {
  const row = await first<{ s: number }>(
    db,
    'SELECT coalesce(sum(cost_usd), 0) AS s FROM ai_generation_jobs WHERE created_at >= ?',
    monthStartIso(now),
  );
  return Number(row?.s ?? 0);
}

export async function usage(env: Env) {
  const spent = await spendThisMonth(env.DB);
  const budget = config(env).aiMonthlyBudgetUsd;
  const calls = await first<{ n: number }>(env.DB, 'SELECT count(id) AS n FROM ai_generation_jobs WHERE created_at >= ?', monthStartIso());
  return {
    configured: isConfigured(env),
    model: config(env).aiModel,
    spent_usd: spent,
    budget_usd: budget,
    remaining_usd: Math.max(budget - spent, 0),
    calls_this_month: Number(calls?.n ?? 0),
    over_budget: spent >= budget,
  };
}

async function checkBudget(env: Env) {
  if ((await spendThisMonth(env.DB)) >= config(env).aiMonthlyBudgetUsd) {
    throw new AIBudgetReached(
      'Miesięczny budżet na funkcje AI został wyczerpany. Nauka i wymowa działają dalej, a limit odnowi się pierwszego dnia miesiąca.',
    );
  }
}

interface Completion {
  data: any;
  inputTokens: number;
  outputTokens: number;
  model: string;
}

async function complete(env: Env, system: string, prompt: string, schema: SchemaName, effort: string, maxTokens: number): Promise<Completion> {
  if (!isConfigured(env)) throw new AINotConfigured('Funkcje AI nie są skonfigurowane — brakuje zmiennej ANTHROPIC_API_KEY.');
  const model = config(env).aiModel;
  let response: Response;
  try {
    response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': env.ANTHROPIC_API_KEY!,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: maxTokens,
        system,
        messages: [{ role: 'user', content: prompt }],
        thinking: { type: 'adaptive' },
        output_config: { effort, format: { type: 'json_schema', schema: (schemas as any)[schema] } },
      }),
    });
  } catch (exc) {
    throw new AIError(`Nie udało się połączyć z Anthropic: ${exc}`);
  }
  if (response.status === 401 || response.status === 403) throw new AIError('Klucz API Anthropic został odrzucony.');
  if (response.status === 429) throw new AIError('Anthropic chwilowo ogranicza żądania. Spróbuj za chwilę.');
  if (response.status === 408 || response.status === 504) {
    throw new AIError('Model nie odpowiedział na czas. Spróbuj z mniejszą liczbą pozycji.');
  }
  if (!response.ok) throw new AIError(`Anthropic odpowiedział błędem (HTTP ${response.status}).`);
  const body = (await response.json()) as any;
  const inputTokens = Number(body?.usage?.input_tokens ?? 0);
  const outputTokens = Number(body?.usage?.output_tokens ?? 0);
  if (body?.stop_reason === 'refusal') throw new AIRefused('Model odmówił odpowiedzi na tę prośbę. Spróbuj sformułować ją inaczej.');
  if (body?.stop_reason === 'max_tokens') throw new AIError('Odpowiedź nie zmieściła się w limicie. Poproś o mniej pozycji naraz.');
  const text = (body?.content ?? []).filter((b: any) => b.type === 'text').map((b: any) => b.text).join('');
  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    throw new AIError('Model zwrócił odpowiedź w nieoczekiwanym formacie.');
  }
  return { data, inputTokens, outputTokens, model: body?.model || model };
}

/** Sprawdzenie kształtu odpowiedzi — odpowiednik `schema.model_validate`. */
function validateShape(schema: SchemaName, data: any) {
  const s = (schemas as any)[schema];
  const checkObj = (obj: any, def: any, path: string) => {
    if (typeof obj !== 'object' || obj === null) throw new Error(`${path}: oczekiwano obiektu`);
    for (const key of def.required ?? []) if (!(key in obj)) throw new Error(`${path}.${key}: brak pola`);
  };
  checkObj(data, s, schema);
  if (schema === 'TranslationGrade') {
    if (!Number.isInteger(data.score) || data.score < 0 || data.score > 100) throw new Error('score poza zakresem 0–100');
  }
}

const REPAIR_NOTE = '\n\nPoprzednia odpowiedź nie spełniła wymagań: {problem}. Odpowiedz jeszcze raz, tym razem trzymając się schematu i zasad co do joty.';

export interface Job {
  id: string;
  cost_usd: number;
}

async function runModel(
  env: Env,
  user: CurrentUser | null,
  kind: string,
  system: string,
  prompt: string,
  schema: SchemaName,
  effort: string,
  maxTokens: number,
  validate?: (data: any) => void,
): Promise<{ data: any; job: Job }> {
  await checkBudget(env);
  const model = config(env).aiModel;
  let attemptPrompt = prompt;
  let lastProblem = '';
  for (const attempt of [1, 2]) {
    let completion: Completion;
    try {
      completion = await complete(env, system, attemptPrompt, schema, effort, maxTokens);
    } catch (exc) {
      if (exc instanceof AIError && !(exc instanceof AINotConfigured)) {
        await env.DB.prepare(
          `INSERT INTO ai_generation_jobs (id, user_id, kind, status, model, prompt, error, created_at)
           VALUES (?, ?, ?, 'failed', ?, ?, ?, ?)`,
        )
          .bind(uuid(), user?.id ?? null, kind, model, prompt.slice(0, 4000), exc.message, iso())
          .run();
      }
      throw exc;
    }
    const job: Job = { id: uuid(), cost_usd: costOf(completion.model, completion.inputTokens, completion.outputTokens) };
    let problem: string | null = null;
    try {
      validateShape(schema, completion.data);
      validate?.(completion.data);
    } catch (exc) {
      problem = String((exc as Error).message ?? exc).slice(0, 300);
    }
    await env.DB.prepare(
      `INSERT INTO ai_generation_jobs (id, user_id, kind, status, model, prompt, result, error, input_tokens, output_tokens, cost_usd, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        job.id,
        user?.id ?? null,
        kind,
        problem ? 'failed' : 'ready',
        completion.model,
        prompt.slice(0, 4000),
        problem ? null : JSON.stringify(completion.data),
        problem,
        completion.inputTokens,
        completion.outputTokens,
        job.cost_usd,
        iso(),
      )
      .run();
    if (!problem) return { data: completion.data, job };
    lastProblem = problem;
    if (attempt === 2) break;
    attemptPrompt = prompt + REPAIR_NOTE.replace('{problem}', lastProblem);
  }
  throw new AIError(`Model nie zwrócił poprawnej odpowiedzi. Powód: ${lastProblem || 'nieznany'}`);
}

// ── pamięć podręczna ─────────────────────────────────────────────────────
const enc = new TextEncoder();
export async function cacheKey(kind: string, ...parts: string[]): Promise<string> {
  const raw = [kind, ...parts.map((p) => p.split(/\s+/).filter(Boolean).join(' ').trim().toLowerCase())].join('|');
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(raw));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
async function cached(db: D1Database, key: string): Promise<any | null> {
  const row = await first<{ payload: string }>(db, 'SELECT payload FROM ai_cache WHERE cache_key = ?', key);
  return row ? json(row.payload, null) : null;
}
async function remember(db: D1Database, key: string, kind: string, payload: unknown) {
  await db
    .prepare('INSERT OR IGNORE INTO ai_cache (id, cache_key, kind, payload, created_at) VALUES (?, ?, ?, ?, ?)')
    .bind(uuid(), key, kind, JSON.stringify(payload), iso())
    .run();
}

export function describeItem(item: Item): string {
  const lines = [`Hasło portugalskie: ${displayPt(item)}`, `Znaczenie po polsku: ${item.pl}`];
  if (item.part_of_speech) lines.push(`Część mowy: ${item.part_of_speech}`);
  if (item.notes) lines.push(`Notatka: ${item.notes}`);
  if (item.examples.length) lines.push(`Zdanie przykładowe: ${item.examples[0].pt}`);
  return lines.join('\n');
}

// ── zadania ──────────────────────────────────────────────────────────────
export async function generateSet(env: Env, user: CurrentUser, topic: string, count: number, level: string, avoid: string[]) {
  const lines = [
    `Przygotuj ${count} pozycji do nauki na temat: ${topic}`,
    `Docelowy poziom: ${level}.`,
    'Mają to być pojedyncze słowa związane z tematem, nie zwroty ani zdania.',
  ];
  if (avoid.length) lines.push(`Pomiń hasła, które uczeń już zna: ${avoid.slice(0, 150).join(', ')}.`);
  const check = (result: any) => {
    const items = result.items ?? [];
    if (!items.length) throw new Error('zestaw był pusty');
    const seen = new Set(items.map((i: any) => `${String(i.pt).trim().toLowerCase()}|${String(i.pl).trim().toLowerCase()}`));
    if (seen.size !== items.length) throw new Error('zestaw zawierał powtórzone pozycje');
    for (const entry of items) {
      if (entry.part_of_speech === 'noun' && !(entry.article && entry.gender)) throw new Error(`rzeczownik ${entry.pt} bez rodzajnika lub rodzaju`);
    }
  };
  return runModel(env, user, 'set', SYSTEMS.set, lines.join('\n'), 'GeneratedSet', 'high', MAX_TOKENS_SET, check);
}

export async function explainMistake(env: Env, user: CurrentUser, item: Item, userAnswer: string, expected: string) {
  const key = await cacheKey('explain', item.id, userAnswer, expected);
  const hit = await cached(env.DB, key);
  if (hit) return { payload: hit, cached: true };
  const prompt = `${describeItem(item)}\nPoprawna odpowiedź: ${expected}\nOdpowiedź ucznia: ${userAnswer}\n\nWyjaśnij, na czym polega różnica.`;
  const { data } = await runModel(env, user, 'explain', SYSTEMS.explain, prompt, 'Explanation', 'low', MAX_TOKENS_SHORT);
  const payload = { verdict: data.verdict, explanation: data.explanation };
  await remember(env.DB, key, 'explain', payload);
  return { payload, cached: false };
}

export async function gradeTranslation(env: Env, user: CurrentUser, promptPl: string, expectedPt: string, userAnswer: string) {
  const key = await cacheKey('grade', promptPl, expectedPt, userAnswer);
  const hit = await cached(env.DB, key);
  if (hit) return { payload: hit, cached: true };
  const prompt = `Zdanie po polsku: ${promptPl}\nWersja wzorcowa po portugalsku: ${expectedPt}\nTłumaczenie ucznia: ${userAnswer}\n\nOceń tłumaczenie ucznia.`;
  const { data } = await runModel(env, user, 'grade', SYSTEMS.grade, prompt, 'TranslationGrade', 'low', MAX_TOKENS_SHORT);
  const payload = { score: data.score, corrected: data.corrected, feedback: data.feedback };
  await remember(env.DB, key, 'grade', payload);
  return { payload, cached: false };
}

export async function makeExamples(env: Env, user: CurrentUser, item: Item, count = 2) {
  const key = await cacheKey('examples', item.id, String(count));
  const hit = await cached(env.DB, key);
  if (hit) return { examples: (hit.examples ?? []) as { pt: string; pl: string }[], cached: true };
  const prompt = `${describeItem(item)}\n\nUłóż ${count} zdania przykładowe z tym hasłem, odpowiednie dla poziomu ${item.cefr_level}.`;
  const { data } = await runModel(env, user, 'examples', SYSTEMS.examples, prompt, 'ExampleSet', 'low', MAX_TOKENS_SHORT, (r) => {
    if (!(r.examples ?? []).length) throw new Error('brak zdań');
  });
  const payload = { examples: (data.examples as any[]).map((e) => ({ pt: e.pt, pl: e.pl })) };
  await remember(env.DB, key, 'examples', payload);
  return { examples: payload.examples, cached: false };
}

/** Krótka czytanka ze znanych słów, z pytaniami do tekstu. */
export async function writeReading(env: Env, user: CurrentUser, topic: string, level: string, known: string[]) {
  const lines = [
    `Napisz czytankę na poziomie ${level}.`,
    topic ? `Temat podany przez ucznia: ${topic}` : 'Temat wybierz: zwykła scena z życia w Portugalii, z małą puentą.',
  ];
  if (known.length) lines.push(`Uczeń zna te słowa, użyj naturalnie jak najwięcej z nich: ${known.join(', ')}.`);
  const check = (r: any) => {
    if (r.sentences.length < 5 || r.sentences.length > 12) throw new Error('tekst ma mieć od 6 do 10 zdań');
    if (r.sentences.some((x: any) => String(x.pt).length > 200)) throw new Error('zdania są za długie');
    if (r.questions.length !== 3) throw new Error('mają być dokładnie 3 pytania');
    for (const x of r.questions) {
      if (x.options.length !== 3 || new Set(x.options).size !== 3) throw new Error('każde pytanie ma mieć 3 różne odpowiedzi');
      if (!Number.isInteger(x.answer) || x.answer < 0 || x.answer > 2) throw new Error('answer to numer odpowiedzi: 0, 1 albo 2');
    }
  };
  const { data } = await runModel(env, user, 'reading', SYSTEMS.reading, lines.join('\n'), 'ReadingText', 'medium', MAX_TOKENS_BREAKDOWN, check);
  return {
    title_pt: String(data.title_pt).slice(0, 80),
    title_pl: String(data.title_pl).slice(0, 80),
    level: level as 'A1' | 'A2' | 'B1',
    scene: data.scene,
    sentences: data.sentences.map((x: any) => ({ pt: String(x.pt).trim(), pl: String(x.pl).trim() })),
    questions: data.questions.map((x: any) => ({ pt: x.pt, pl: x.pl, options: x.options, answer: x.answer })),
  };
}

const WORD_RE = /[\p{L}\p{M}]+(?:[’'\-][\p{L}\p{M}]+)*/gu;
export const wordsIn = (text: string) => text.match(WORD_RE) ?? [];

export async function breakdown(env: Env, user: CurrentUser, text: string, meaning: string | null) {
  const clean = text.split(/\s+/).filter(Boolean).join(' ');
  const tokens = wordsIn(clean);
  if (!tokens.length) throw new AIError('Nie ma tu słowa do opisania.');
  const key = await cacheKey('breakdown', clean);
  const hit = await cached(env.DB, key);
  if (hit) return { payload: hit, cached: true };
  const lines = [`Zwrot portugalski: ${clean}`];
  if (meaning) lines.push(`Znaczenie całości po polsku: ${meaning}`);
  lines.push(`Opisz kolejno te słowa, wszystkie i tylko te:\n${tokens.map((w, i) => `${i + 1}. ${w}`).join('\n')}`);
  const check = (result: any) => {
    const got = (result.words ?? []).map((g: any) => String(g.word).trim().toLowerCase());
    const want = tokens.map((w) => w.toLowerCase());
    if (got.join('\u0000') !== want.join('\u0000')) {
      throw new Error(`lista słów się nie zgadza — oczekiwano ${want.join(', ')}, przyszło ${got.join(', ') || 'nic'}`);
    }
  };
  const { data } = await runModel(env, user, 'breakdown', SYSTEMS.breakdown, lines.join('\n'), 'PhraseBreakdown', 'medium', MAX_TOKENS_BREAKDOWN, check);
  const payload = {
    literal: data.literal,
    words: (data.words as any[]).map((w) => ({ word: w.word, lemma: w.lemma, pos: w.pos, pl: w.pl, form: w.form ?? null, note: w.note ?? null })),
  };
  await remember(env.DB, key, 'breakdown', payload);
  return { payload, cached: false };
}
