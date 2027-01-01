import { Hono } from 'hono';
import { config, type AppEnv, type Ctx } from '../env';
import { first, iso, run, uuid } from '../db';
import { conflict, forbidden, notFound, unauthorized } from '../http';
import { jsonBody, parse } from '../validate';
import {
  REFRESH,
  createAccessToken,
  createRefreshToken,
  decodeToken,
  hashPassword,
  needsRehash,
  loadUser,
  rateLimit,
  requireUser,
  verifyPassword,
} from '../auth';
import { meOut, userOut } from '../serialize';
import { secretEquals } from '../log';
import { linkOwner, usePasswordLink } from '../services/passwordLinks';

export const DEFAULT_MODES = ['flashcard', 'mcq_pt_pl', 'mcq_pl_pt', 'typing', 'cloze', 'matching', 'word_bank', 'listening'];
const REFRESH_COOKIE = 'porto_refresh';

function cookie(c: Ctx, value: string, maxAge: number) {
  const cfg = config(c.env);
  const parts = [`${REFRESH_COOKIE}=${value}`, `Max-Age=${maxAge}`, 'Path=/api/auth', 'HttpOnly'];
  parts.push(`expires=${new Date(Date.now() + maxAge * 1000).toUTCString()}`);
  if (cfg.cookieDomain) parts.push(`Domain=${cfg.cookieDomain}`);
  if (cfg.cookieSecure) parts.push('Secure');
  parts.push(`SameSite=${cfg.cookieSameSite.charAt(0).toUpperCase()}${cfg.cookieSameSite.slice(1)}`);
  c.header('Set-Cookie', parts.join('; '), { append: true });
}
const setRefresh = async (c: Ctx, userId: string) =>
  cookie(c, await createRefreshToken(c.env, userId), config(c.env).refreshDays * 86400);
const clearRefresh = (c: Ctx) => cookie(c, '""', 0);

function readCookie(c: Ctx, name: string): string | null {
  for (const part of (c.req.header('cookie') ?? '').split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === name) return rest.join('=').replace(/^"|"$/g, '') || null;
  }
  return null;
}

const RegisterIn = {
  email: { t: 'email' as const },
  password: { t: 'str' as const, min: 8, max: 128 },
  display_name: { t: 'str' as const, min: 1, max: 80 },
  invite_code: { t: 'str' as const },
  timezone: { t: 'str' as const, def: 'Europe/Warsaw' },
};
const LoginIn = { email: { t: 'email' as const }, password: { t: 'str' as const } };

export const auth = new Hono<AppEnv>();

auth.post('/register', async (c) => {
  await rateLimit(c, 'auth', 10, 60, 'AUTH_RATE_LIMITED');
  const body = parse<any>(RegisterIn, await jsonBody(c.req.raw));
  if (!(await secretEquals(body.invite_code, config(c.env).inviteCode))) throw forbidden('INVITE_INVALID', 'Nieprawidłowy kod zaproszenia.');
  const email = body.email.trim().toLowerCase();
  const existing = await first<{ id: string; password_hash: string }>(
    c.env.DB,
    'SELECT id, password_hash FROM users WHERE lower(email) = ?',
    email,
  );
  const now = iso();
  if (existing) throw conflict('EMAIL_TAKEN', 'Konto z tym adresem już istnieje.');
  const id = uuid();
  await c.env.DB.batch([
    c.env.DB.prepare(
      'INSERT INTO users (id, email, password_hash, display_name, timezone, created_at, last_login_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ).bind(id, email, await hashPassword(c.env, body.password), body.display_name.trim(), body.timezone, now, now),
    c.env.DB.prepare('INSERT INTO user_settings (user_id, enabled_modes) VALUES (?, ?)').bind(id, JSON.stringify(DEFAULT_MODES)),
  ]);
  const user = (await loadUser(c.env.DB, id))!;
  await setRefresh(c, id);
  return c.json({ access_token: await createAccessToken(c.env, id), token_type: 'bearer', user: userOut(user) });
});

auth.post('/login', async (c) => {
  await rateLimit(c, 'auth', 10, 60, 'AUTH_RATE_LIMITED');
  const body = parse<any>(LoginIn, await jsonBody(c.req.raw));
  const email = body.email.trim().toLowerCase();
  const row = await first<{ id: string; password_hash: string }>(c.env.DB, 'SELECT id, password_hash FROM users WHERE lower(email) = ?', email);
  if (!row || !(await verifyPassword(c.env, body.password, row.password_hash))) {
    throw unauthorized('CREDENTIALS_INVALID', 'Nieprawidłowy e-mail lub hasło.');
  }
  // Skrót z dawnego backendu (argon2) albo słabszy niż obecny zapisuje się
  // na nowo — przy następnym logowaniu sprawdzenie jest już tanie.
  if (needsRehash(row.password_hash)) {
    await run(c.env.DB, 'UPDATE users SET password_hash = ?, last_login_at = ? WHERE id = ?',
      await hashPassword(c.env, body.password), iso(), row.id);
  } else {
    await run(c.env.DB, 'UPDATE users SET last_login_at = ? WHERE id = ?', iso(), row.id);
  }
  const user = (await loadUser(c.env.DB, row.id))!;
  await setRefresh(c, user.id);
  return c.json({ access_token: await createAccessToken(c.env, user.id), token_type: 'bearer', user: userOut(user) });
});

const LinkIn = { token: { t: 'str' as const, min: 1, max: 200 } };
const deadLink = () => notFound('LINK_INVALID', 'Link jest zużyty albo wygasł. Poproś o nowy.');

/** Czyj to link — ekran wita po imieniu i podpowiada adres do logowania. */
auth.post('/link', async (c) => {
  await rateLimit(c, 'auth', 10, 60, 'AUTH_RATE_LIMITED');
  const { token } = parse<{ token: string }>(LinkIn, await jsonBody(c.req.raw));
  const owner = await linkOwner(c.env.DB, token, Date.now());
  if (!owner) throw deadLink();
  return c.json({ email: owner.email, display_name: owner.display_name });
});

/** Nowe hasło z linku; od razu loguje. */
auth.post('/link/password', async (c) => {
  await rateLimit(c, 'auth', 10, 60, 'AUTH_RATE_LIMITED');
  const body = parse<{ token: string; password: string }>({ ...LinkIn, password: RegisterIn.password }, await jsonBody(c.req.raw));
  const owner = await linkOwner(c.env.DB, body.token, Date.now());
  if (!owner || !(await usePasswordLink(c.env.DB, body.token, await hashPassword(c.env, body.password), Date.now()))) throw deadLink();
  const user = (await loadUser(c.env.DB, owner.id))!;
  await setRefresh(c, user.id);
  return c.json({ access_token: await createAccessToken(c.env, user.id), token_type: 'bearer', user: userOut(user) });
});

auth.post('/refresh', async (c) => {
  const token = readCookie(c, REFRESH_COOKIE);
  if (!token) throw unauthorized('NO_REFRESH_TOKEN', 'Brak sesji. Zaloguj się.');
  const userId = await decodeToken(c.env, token, REFRESH);
  const user = userId ? await loadUser(c.env.DB, userId) : null;
  if (!user) {
    clearRefresh(c);
    return c.json(unauthorized('REFRESH_INVALID', 'Sesja wygasła. Zaloguj się ponownie.').body(), 401);
  }
  await setRefresh(c, user.id);
  return c.json({ access_token: await createAccessToken(c.env, user.id), token_type: 'bearer', user: userOut(user) });
});

auth.post('/logout', requireUser, (c) => {
  clearRefresh(c);
  return c.body(null, 204);
});

auth.get('/me', requireUser, (c) => c.json(meOut(c.get('user'))));
