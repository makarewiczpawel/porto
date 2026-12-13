/**
 * Logowanie: JWT (HS256, zgodne z PyJWT — tokeny wydane przez stary backend
 * działają dalej, o ile sekrety są te same), hasła i ciasteczko odświeżania.
 *
 * Hasła: PBKDF2-SHA256 z WebCrypto (100 tys. iteracji — górna granica
 * Workers) i „pieprzem” trzymanym w sekretach Workera, więc wyciek samej bazy
 * nie wystarcza do łamania haseł. Skróty argon2id z dawnego backendu są
 * sprawdzane przy logowaniu (services/argon2.ts, wymaga płatnego planu) i od
 * razu zapisywane na nowo jako PBKDF2.
 */
import type { Context, Next } from 'hono';
import { config, type AppEnv, type CurrentUser, type Env } from './env';
import { first, run } from './db';
import { tooMany, unauthorized } from './http';
import { verifyArgon2id } from './services/argon2';

const enc = new TextEncoder();

function b64url(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let bin = '';
  for (const b of arr) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64urlDecode(text: string): Uint8Array {
  const pad = text.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((text.length + 3) % 4);
  const bin = atob(pad);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

const keyCache = new Map<string, Promise<CryptoKey>>();
function hmacKey(secret: string): Promise<CryptoKey> {
  let key = keyCache.get(secret);
  if (!key) {
    key = crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
    keyCache.set(secret, key);
  }
  return key;
}

export const ACCESS = 'access';
export const REFRESH = 'refresh';

function randomHex(bytes: number): string {
  return [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function encode(subject: string, kind: string, secret: string, lifetimeSeconds: number): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(enc.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const payload = b64url(
    enc.encode(JSON.stringify({ sub: subject, typ: kind, iat: now, exp: now + lifetimeSeconds, jti: randomHex(16) })),
  );
  const signature = await crypto.subtle.sign('HMAC', await hmacKey(secret), enc.encode(`${header}.${payload}`));
  return `${header}.${payload}.${b64url(signature)}`;
}

export const createAccessToken = (env: Env, userId: string) =>
  encode(userId, ACCESS, env.JWT_SECRET, config(env).accessMinutes * 60);
export const createRefreshToken = (env: Env, userId: string) =>
  encode(userId, REFRESH, env.JWT_REFRESH_SECRET, config(env).refreshDays * 86400);

/** Id użytkownika albo null, gdy token jest zły, przeterminowany albo innego rodzaju. */
export async function decodeToken(env: Env, token: string, kind: string): Promise<string | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const header = JSON.parse(new TextDecoder().decode(b64urlDecode(parts[0])));
    if (header.alg !== 'HS256') return null;
    const secret = kind === ACCESS ? env.JWT_SECRET : env.JWT_REFRESH_SECRET;
    const ok = await crypto.subtle.verify('HMAC', await hmacKey(secret), b64urlDecode(parts[2]), enc.encode(`${parts[0]}.${parts[1]}`));
    if (!ok) return null;
    const payload = JSON.parse(new TextDecoder().decode(b64urlDecode(parts[1])));
    const now = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== 'number' || payload.exp <= now) return null;
    if (typeof payload.iat === 'number' && payload.iat > now + 60) return null;
    if (payload.typ !== kind) return null;
    if (typeof payload.sub !== 'string' || !/^[0-9a-f-]{32,36}$/i.test(payload.sub)) return null;
    return payload.sub.toLowerCase();
  } catch {
    return null;
  }
}

// ── hasła ────────────────────────────────────────────────────────────────
const PBKDF2_ITERATIONS = 100_000;

async function derive(password: string, salt: Uint8Array, iterations: number, pepper: string): Promise<Uint8Array> {
  const material = await crypto.subtle.importKey('raw', enc.encode(`${pepper}\u0000${password}`), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, material, 256);
  return new Uint8Array(bits);
}

const pepperOf = (env: Env) => env.PASSWORD_PEPPER ?? env.JWT_SECRET;

export async function hashPassword(env: Env, password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derive(password, salt, PBKDF2_ITERATIONS, pepperOf(env));
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${b64url(salt)}$${b64url(hash)}`;
}

export const isLegacyHash = (stored: string) => stored.startsWith('$argon2');

/** Czy zapisany skrót trzeba po udanym logowaniu przeliczyć na bieżący format. */
export const needsRehash = (stored: string) =>
  isLegacyHash(stored) || Number(stored.split('$')[1]) < PBKDF2_ITERATIONS;

export async function verifyPassword(env: Env, password: string, stored: string): Promise<boolean> {
  if (stored.startsWith('$argon2id$')) return verifyArgon2id(password, stored);
  const [scheme, iterations, salt, hash] = stored.split('$');
  if (scheme !== 'pbkdf2_sha256' || !iterations || !salt || !hash) return false;
  const got = await derive(password, b64urlDecode(salt), Number(iterations), pepperOf(env));
  const want = b64urlDecode(hash);
  if (got.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < got.length; i++) diff |= got[i] ^ want[i];
  return diff === 0;
}

// ── bieżący użytkownik ───────────────────────────────────────────────────
export async function loadUser(db: D1Database, userId: string): Promise<CurrentUser | null> {
  const row = await first<any>(
    db,
    `SELECT u.*, s.user_id AS s_user_id, s.daily_goal, s.new_per_day, s.review_limit, s.desired_retention,
            s.enabled_modes, s.tts_voice, s.tts_speed, s.autoplay_audio, s.accent_strict, s.content_focus,
            s.catch_up_until, s.catch_up_from
       FROM users u LEFT JOIN user_settings s ON s.user_id = u.id WHERE u.id = ?`,
    userId,
  );
  if (!row) return null;
  const { s_user_id, daily_goal, new_per_day, review_limit, desired_retention, enabled_modes, tts_voice, tts_speed,
    autoplay_audio, accent_strict, content_focus, catch_up_until, catch_up_from, ...user } = row;
  return {
    ...user,
    settings: {
      user_id: s_user_id ?? row.id,
      daily_goal: daily_goal ?? 25,
      new_per_day: new_per_day ?? 10,
      review_limit: review_limit ?? 100,
      desired_retention: desired_retention ?? 0.9,
      enabled_modes: enabled_modes ?? '[]',
      tts_voice: tts_voice ?? 'pt-PT-Wavenet-A',
      tts_speed: tts_speed ?? 1,
      autoplay_audio: autoplay_audio ?? 1,
      accent_strict: accent_strict ?? 0,
      content_focus: content_focus ?? 'words',
      catch_up_until: catch_up_until ?? null,
      catch_up_from: catch_up_from ?? null,
    },
  };
}

export async function requireUser(c: Context<AppEnv>, next: Next) {
  const header = c.req.header('authorization') ?? '';
  if (!header.toLowerCase().startsWith('bearer ')) throw unauthorized();
  const userId = await decodeToken(c.env, header.slice(7).trim(), ACCESS);
  if (!userId) throw unauthorized('TOKEN_INVALID', 'Sesja wygasła. Zaloguj się ponownie.');
  const user = await loadUser(c.env.DB, userId);
  if (!user) throw unauthorized('TOKEN_INVALID', 'Sesja wygasła. Zaloguj się ponownie.');
  c.set('user', user);
  await next();
}

// ── limit żądań ──────────────────────────────────────────────────────────
/** Okno przesuwne w D1 — wspólne dla wszystkich instancji Workera. */
export async function rateLimit(c: Context<AppEnv>, name: string, limit: number, windowSeconds: number, code: string) {
  const ip = c.req.header('cf-connecting-ip') ?? c.req.header('x-forwarded-for') ?? 'unknown';
  const bucket = `${name}:${ip}`;
  const now = Date.now();
  const since = now - windowSeconds * 1000;
  const row = await first<{ n: number }>(c.env.DB, 'SELECT count(*) AS n FROM rate_hits WHERE bucket = ? AND hit_at > ?', bucket, since);
  if ((row?.n ?? 0) >= limit) throw tooMany(code, 'Za dużo prób. Spróbuj ponownie za chwilę.');
  await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO rate_hits (bucket, hit_at) VALUES (?, ?)').bind(bucket, now),
    c.env.DB.prepare('DELETE FROM rate_hits WHERE hit_at < ?').bind(now - 86_400_000),
  ]);
}

export async function resetRateLimits(db: D1Database) {
  await run(db, 'DELETE FROM rate_hits');
}
