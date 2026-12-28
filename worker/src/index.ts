/**
 * Porto na Cloudflare Workers — API nauki portugalskiego.
 *
 * Ten sam kontrakt co dawny backend FastAPI (Railway): te same ścieżki, pola
 * i kody błędów, więc frontend działa bez zmian. Dane w D1, nagrania w R2.
 */
import { Hono } from 'hono';
import { config, type AppEnv } from './env';
import { ApiError } from './http';
import { first } from './db';
import { auth } from './routes/auth';
import { content } from './routes/content';
import { study } from './routes/study';
import { quizzes } from './routes/quizzes';
import { statsRoutes, overview } from './routes/stats';
import { speakingRoutes } from './routes/speaking';
import { gamesRoutes } from './routes/games';
import { reminderRoutes } from './routes/reminders';
import { readingRoutes } from './routes/reading';
import { audio } from './routes/audio';
import { aiRoutes } from './routes/ai';
import { admin } from './routes/admin';
import { requireUser } from './auth';
import { logError } from './log';
import { sendDue } from './services/reminders';
import { topUpLibrary } from './services/voiceLibrary';
import type { Env } from './env';

const VERSION = '0.1.0';

const app = new Hono<AppEnv>();

// CORS z ciasteczkami: źródło musi być wymienione wprost.
app.use('*', async (c, next) => {
  const origin = c.req.header('origin');
  const allowed = origin && config(c.env).corsOrigins.includes(origin);
  if (c.req.method === 'OPTIONS' && origin) {
    if (!allowed) return c.text('Disallowed CORS origin', 400);
    return new Response(null, {
      status: 200,
      headers: {
        'access-control-allow-origin': origin,
        'access-control-allow-credentials': 'true',
        'access-control-allow-methods': 'DELETE, GET, HEAD, OPTIONS, PATCH, POST, PUT',
        'access-control-allow-headers': c.req.header('access-control-request-headers') ?? '*',
        'access-control-max-age': '600',
        vary: 'Origin',
      },
    });
  }
  await next();
  if (allowed) {
    c.res.headers.set('access-control-allow-origin', origin!);
    c.res.headers.set('access-control-allow-credentials', 'true');
    c.res.headers.append('vary', 'Origin');
  }
});

app.onError((err, c) => {
  if (err instanceof ApiError) return c.json(err.body(), err.status as 400);
  logError('Nieobsłużony błąd', err, { method: c.req.method, path: c.req.path });
  return c.json({ error: { code: 'INTERNAL_ERROR', message: 'Błąd serwera.', details: {} } }, 500);
});
app.notFound((c) => c.json({ error: { code: 'NOT_FOUND', message: 'Not Found', details: {} } }, 404));

// "runtime" pozwala odróżnić, czy odpowiada Worker, czy jeszcze Railway.
app.get('/api/health', async (c) => {
  let db = false;
  try {
    await first(c.env.DB, 'SELECT 1 AS ok');
    db = true;
  } catch {
    db = false;
  }
  return c.json({ status: db ? 'ok' : 'degraded', db, version: VERSION, runtime: 'cloudflare-workers' });
});

app.route('/api/auth', auth);
app.route('/api/study', study);
app.route('/api/quizzes', quizzes);
app.route('/api/stats', statsRoutes);
app.route('/api/speaking', speakingRoutes);
app.route('/api/games', gamesRoutes);
app.route('/api/reading', readingRoutes);
app.route('/api/reminders', reminderRoutes);
app.route('/api/audio', audio);
app.route('/api/ai', aiRoutes);
app.route('/api/admin', admin);
app.route('/api', content);

// Stary adres statystyk — aplikacja w telefonie może być starsza niż serwer.
app.get('/api/study/stats/overview', requireUser, async (c) => c.json(await overview(c.env.DB, c.get('user'))));

export default {
  fetch: app.fetch,
  // Co kwadrans: przypomnienia, a przy okazji nagrania do nowych słów. Jedno
  // nie może przewrócić drugiego.
  async scheduled(controller, env) {
    const [reminders, clips] = await Promise.allSettled([sendDue(env, controller.scheduledTime), topUpLibrary(env)]);
    if (reminders.status === 'rejected') logError('Przypomnienia padły', reminders.reason);
    if (clips.status === 'rejected') logError('Dogrywanie wymowy padło', clips.reason);
    const sent = reminders.status === 'fulfilled' ? reminders.value : null;
    const recorded = clips.status === 'fulfilled' ? clips.value : 0;
    if (sent?.sent || recorded) console.log(JSON.stringify({ message: 'Cron', ...sent, recorded }));
  },
} satisfies ExportedHandler<Env>;
