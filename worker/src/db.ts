/**
 * Dostęp do D1.
 *
 * Darmowy plan D1 ma limit 50 zapytań na jedno wywołanie Workera i 100
 * parametrów na zapytanie. Stąd dwie zasady w całym kodzie:
 * - listy identyfikatorów idą jako JEDEN parametr JSON rozwijany przez
 *   json_each(), nigdy jako „IN (?, ?, …)”,
 * - zapisy jednego żądania zbiera się w db.batch() — jedna transakcja,
 *   jedno wywołanie.
 */
export type Row = Record<string, any>;

export async function all<T = Row>(db: D1Database, sql: string, ...params: unknown[]): Promise<T[]> {
  const res = await db.prepare(sql).bind(...params.map(bindable)).all<T>();
  return res.results ?? [];
}

export async function first<T = Row>(db: D1Database, sql: string, ...params: unknown[]): Promise<T | null> {
  return db.prepare(sql).bind(...params.map(bindable)).first<T>();
}

export async function run(db: D1Database, sql: string, ...params: unknown[]): Promise<D1Result> {
  return db.prepare(sql).bind(...params.map(bindable)).run();
}

export const stmt = (db: D1Database, sql: string, ...params: unknown[]) => db.prepare(sql).bind(...params.map(bindable));

/** D1 nie przyjmuje undefined ani booleanów — zamiana na null i 0/1. */
function bindable(value: unknown): unknown {
  if (value === undefined) return null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  return value;
}

export async function batch(db: D1Database, statements: D1PreparedStatement[]): Promise<void> {
  // Pusta partia to błąd w D1; większe rozbija się na kawałki, żeby żadne
  // pojedyncze wywołanie nie przekroczyło limitu rozmiaru.
  for (let i = 0; i < statements.length; i += 80) {
    await db.batch(statements.slice(i, i + 80));
  }
}

export const bool = (v: unknown): boolean => v === 1 || v === true || v === '1';
export const json = <T = any>(v: unknown, fallback: T): T => {
  if (v === null || v === undefined || v === '') return fallback;
  if (typeof v !== 'string') return v as T;
  try {
    return JSON.parse(v) as T;
  } catch {
    return fallback;
  }
};
/** Lista identyfikatorów jako jeden parametr: `... IN (SELECT value FROM json_each(?))`. */
export const idList = (ids: Iterable<string>) => JSON.stringify([...ids]);

export const uuid = () => crypto.randomUUID();
/** Znacznik czasu w formacie przechowywanym w bazie. */
export const iso = (ms: number = Date.now()) => new Date(ms).toISOString();
export const ms = (value: string) => Date.parse(value);
