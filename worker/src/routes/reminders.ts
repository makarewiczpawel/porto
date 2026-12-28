/** Przypomnienia o nauce: zgoda urządzenia, pora i próbne powiadomienie. */
import { Hono } from 'hono';
import type { AppEnv, Ctx } from '../env';
import { first, iso, uuid } from '../db';
import { rateLimit, requireUser } from '../auth';
import { badRequest } from '../http';
import { jsonBody, parse } from '../validate';
import { isPushEndpoint } from '../services/push';
import { sendToUser } from '../services/reminders';

export const reminderRoutes = new Hono<AppEnv>();
reminderRoutes.use('*', requireUser);

async function status(c: Ctx) {
  const user = c.get('user');
  const row = await first<{ time: string | null; devices: number }>(
    c.env.DB,
    `SELECT (SELECT time FROM reminders WHERE user_id = ?1) AS time,
            (SELECT count(*) FROM push_subscriptions WHERE user_id = ?1) AS devices`,
    user.id,
  );
  return c.json({ public_key: c.env.VAPID_PUBLIC_KEY, time: row?.time ?? null, devices: Number(row?.devices ?? 0) });
}

reminderRoutes.get('/', status);

reminderRoutes.put('/', async (c) => {
  const user = c.get('user');
  const body = parse<any>(
    {
      time: { t: 'str', pattern: /^([01]\d|2[0-3]):(00|15|30|45)$/ },
      subscription: {
        t: 'obj',
        opt: true,
        shape: {
          endpoint: { t: 'str', min: 10, max: 1000 },
          p256dh: { t: 'str', pattern: /^[\w-]{87}=?$/ },
          auth: { t: 'str', pattern: /^[\w-]{22}(==)?$/ },
        },
      },
    },
    await jsonBody(c.req.raw),
  );
  const db = c.env.DB;
  const writes = [
    // Nowa pora zeruje dzień ostatniej wysyłki, żeby zadziałała już dziś.
    db.prepare(
      `INSERT INTO reminders (user_id, time) VALUES (?1, ?2)
       ON CONFLICT (user_id) DO UPDATE SET last_sent = CASE WHEN time = ?2 THEN last_sent ELSE NULL END, time = ?2`,
    ).bind(user.id, body.time),
  ];
  if (body.subscription) {
    if (!isPushEndpoint(body.subscription.endpoint)) throw badRequest('PUSH_ENDPOINT_UNKNOWN', 'Ta przeglądarka podała nieznany adres powiadomień.');
    writes.push(
      db.prepare(
        `INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth`,
      ).bind(uuid(), user.id, body.subscription.endpoint, body.subscription.p256dh, body.subscription.auth, iso()),
    );
  }
  await db.batch(writes);
  return status(c);
});

reminderRoutes.delete('/', async (c) => {
  const user = c.get('user');
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM reminders WHERE user_id = ?').bind(user.id),
    c.env.DB.prepare('DELETE FROM push_subscriptions WHERE user_id = ?').bind(user.id),
  ]);
  return status(c);
});

reminderRoutes.post('/test', async (c) => {
  await rateLimit(c, 'push-test', 10, 3600, 'PUSH_RATE_LIMITED');
  const sent = await sendToUser(c.env, c.get('user').id, {
    title: 'Olá! Tak będzie wyglądać przypomnienie',
    body: 'Dotknij, żeby otworzyć Porto.',
    url: '/',
  });
  return c.json({ sent });
});
