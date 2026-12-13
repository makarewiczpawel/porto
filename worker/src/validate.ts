/**
 * Mały odpowiednik walidacji Pydantic: typy, zakresy, długości i wartości
 * domyślne pól wejściowych. Błąd ma ten sam kształt co w FastAPI (422,
 * VALIDATION_ERROR), więc komunikaty we froncie się nie zmieniają.
 */
import { ApiError, validationError } from './http';

export type Field =
  | { t: 'str'; min?: number; max?: number; pattern?: RegExp; opt?: boolean; nullable?: boolean; def?: unknown; values?: string[] }
  | { t: 'int' | 'float'; ge?: number; le?: number; opt?: boolean; nullable?: boolean; def?: unknown }
  | { t: 'bool'; opt?: boolean; nullable?: boolean; def?: unknown }
  | { t: 'uuid'; opt?: boolean; nullable?: boolean; def?: unknown }
  | { t: 'email'; opt?: boolean }
  | { t: 'list'; of: Field; min?: number; max?: number; opt?: boolean; nullable?: boolean; def?: unknown }
  | { t: 'obj'; shape: Schema; opt?: boolean; nullable?: boolean; def?: unknown }
  | { t: 'any'; opt?: boolean; def?: unknown };
export type Schema = Record<string, Field>;

const UUID_RE = /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeUuid(value: string): string {
  const hex = value.replace(/-/g, '').toLowerCase();
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export const isUuid = (value: unknown): value is string => typeof value === 'string' && UUID_RE.test(value);

type Problem = { loc: (string | number)[]; msg: string; type: string };

function check(field: Field, value: unknown, loc: (string | number)[], problems: Problem[]): unknown {
  const fail = (msg: string, type = 'value_error') => {
    problems.push({ loc, msg, type });
    return undefined;
  };
  if (value === null) {
    if ('nullable' in field && field.nullable) return null;
    if (field.t === 'any') return null;
    return fail('Input should not be None', 'none_forbidden');
  }
  switch (field.t) {
    case 'any':
      return value;
    case 'str': {
      if (typeof value !== 'string') return fail('Input should be a valid string', 'string_type');
      if (field.min !== undefined && value.length < field.min) return fail(`String should have at least ${field.min} characters`, 'string_too_short');
      if (field.max !== undefined && value.length > field.max) return fail(`String should have at most ${field.max} characters`, 'string_too_long');
      if (field.pattern && !field.pattern.test(value)) return fail('String should match pattern', 'string_pattern_mismatch');
      if (field.values && !field.values.includes(value)) return fail(`Input should be ${field.values.join(', ')}`, 'literal_error');
      return value;
    }
    case 'email': {
      if (typeof value !== 'string' || !EMAIL_RE.test(value.trim())) return fail('value is not a valid email address');
      return value;
    }
    case 'int':
    case 'float': {
      let num = value;
      if (typeof num === 'string' && num.trim() !== '' && !Number.isNaN(Number(num))) num = Number(num);
      if (typeof num === 'boolean' || typeof num !== 'number' || !Number.isFinite(num)) {
        return fail(`Input should be a valid ${field.t === 'int' ? 'integer' : 'number'}`, `${field.t}_type`);
      }
      if (field.t === 'int' && !Number.isInteger(num)) return fail('Input should be a valid integer', 'int_from_float');
      if (field.ge !== undefined && num < field.ge) return fail(`Input should be greater than or equal to ${field.ge}`, 'greater_than_equal');
      if (field.le !== undefined && num > field.le) return fail(`Input should be less than or equal to ${field.le}`, 'less_than_equal');
      return num;
    }
    case 'bool': {
      if (typeof value === 'boolean') return value;
      if (value === 0 || value === 1) return Boolean(value);
      if (typeof value === 'string' && ['true', 'false', '1', '0'].includes(value.toLowerCase())) {
        return ['true', '1'].includes(value.toLowerCase());
      }
      return fail('Input should be a valid boolean', 'bool_type');
    }
    case 'uuid': {
      if (!isUuid(value)) return fail('Input should be a valid UUID', 'uuid_parsing');
      return normalizeUuid(value);
    }
    case 'list': {
      if (!Array.isArray(value)) return fail('Input should be a valid list', 'list_type');
      if (field.min !== undefined && value.length < field.min) return fail(`List should have at least ${field.min} items`, 'too_short');
      if (field.max !== undefined && value.length > field.max) return fail(`List should have at most ${field.max} items`, 'too_long');
      return value.map((entry, index) => check(field.of, entry, [...loc, index], problems));
    }
    case 'obj': {
      if (typeof value !== 'object' || Array.isArray(value)) return fail('Input should be a valid dictionary', 'dict_type');
      return parseShape(field.shape, value as Record<string, unknown>, loc, problems);
    }
  }
}

function parseShape(schema: Schema, input: Record<string, unknown>, loc: (string | number)[], problems: Problem[]) {
  const out: Record<string, unknown> = {};
  for (const [name, field] of Object.entries(schema)) {
    if (!(name in input) || input[name] === undefined) {
      if ('def' in field && field.def !== undefined) {
        out[name] = typeof field.def === 'function' ? (field.def as () => unknown)() : field.def;
      } else if (!field.opt) {
        problems.push({ loc: [...loc, name], msg: 'Field required', type: 'missing' });
      }
      continue;
    }
    out[name] = check(field, input[name], [...loc, name], problems);
  }
  return out;
}

/** Waliduje obiekt; zwraca tylko pola ze schematu (jak model Pydantic).
 *  Pola nieobecne w wejściu i bez wartości domyślnej nie pojawiają się w
 *  wyniku — odpowiednik `exclude_unset`. */
export function parse<T = Record<string, any>>(schema: Schema, input: unknown, where: 'body' | 'query' = 'body'): T {
  const problems: Problem[] = [];
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    throw validationError([{ loc: [where], msg: 'Input should be a valid dictionary', type: 'dict_type' }]);
  }
  const out = parseShape(schema, input as Record<string, unknown>, [where], problems);
  if (problems.length) throw validationError(problems);
  return out as T;
}

/** Najwięcej, ile przyjmuje API: import CSV to do 500 tys. znaków. */
const MAX_BODY_BYTES = 1_500_000;

export async function jsonBody(req: Request): Promise<unknown> {
  const declared = Number(req.headers.get('content-length') ?? 0);
  if (declared > MAX_BODY_BYTES) throw new ApiError(413, 'BODY_TOO_LARGE', 'Za duże dane w jednym żądaniu.');
  const text = await req.text();
  if (text.length > MAX_BODY_BYTES) throw new ApiError(413, 'BODY_TOO_LARGE', 'Za duże dane w jednym żądaniu.');
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw validationError([{ loc: ['body'], msg: 'JSON decode error', type: 'json_invalid' }]);
  }
}
