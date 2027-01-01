/** Statystyki i motywacja — jak app/routers/stats.py. */
import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { all, first } from '../db';
import { requireUser } from '../auth';
import { parse } from '../validate';
import * as stats from '../services/stats';
import * as motivation from '../services/motivation';
import { race } from '../services/race';

export const statsRoutes = new Hono<AppEnv>();
statsRoutes.use('*', requireUser);

export async function overview(db: D1Database, user: any) {
  const now = Date.now();
  const byState = Object.fromEntries(
    (
      await all<{ state: string; n: number }>(
        db,
        `SELECT s.state, count(*) AS n FROM user_item_state s JOIN items i ON i.id = s.item_id
          WHERE s.user_id = ? AND i.type = 'word' GROUP BY s.state`,
        user.id,
      )
    ).map((r) => [r.state, r.n]),
  );
  const items = await first<{ n: number }>(db, "SELECT count(*) AS n FROM items WHERE verified = 1 AND type = 'word'");
  const totals = await first<{ total: number; correct: number; ms: number }>(
    db,
    'SELECT count(*) AS total, coalesce(sum(is_correct), 0) AS correct, coalesce(sum(elapsed_ms), 0) AS ms FROM reviews WHERE user_id = ?',
    user.id,
  );
  const total = Number(totals?.total ?? 0);
  return {
    streak: await stats.streak(db, user, stats.localDay(user, now)),
    cards_by_state: byState,
    items_total: Number(items?.n ?? 0),
    reviews_total: total,
    accuracy: total ? stats.round1((Number(totals!.correct) / total) * 100) : 0.0,
    retention_30d: await stats.retention(db, user, now),
    seconds_total: Math.floor(Number(totals?.ms ?? 0) / 1000),
  };
}

statsRoutes.get('/overview', async (c) => c.json(await overview(c.env.DB, c.get('user'))));

statsRoutes.get('/heatmap', async (c) => {
  const user = c.get('user');
  const q = parse<any>({ days: { t: 'int', ge: 7, le: 730, def: 182 } }, c.req.query(), 'query');
  const entries = await stats.heatmap(c.env.DB, user, stats.localDay(user, Date.now()), q.days);
  return c.json({
    days: entries,
    total_reviews: entries.reduce((s, d) => s + d.reviews, 0),
    active_days: entries.filter((d) => d.reviews > 0).length,
  });
});

statsRoutes.get('/forecast', async (c) => {
  const q = parse<any>({ days: { t: 'int', ge: 3, le: 60, def: 14 } }, c.req.query(), 'query');
  const entries = await stats.forecast(c.env.DB, c.get('user'), Date.now(), q.days);
  return c.json({ days: entries, total: entries.reduce((s, d) => s + d.due, 0) });
});

statsRoutes.get('/delayed', async (c) => c.json({ delays: await stats.delayedRecall(c.env.DB, c.get('user')) }));

statsRoutes.get('/hardest', async (c) => {
  const q = parse<any>({ limit: { t: 'int', ge: 1, le: 50, def: 10 } }, c.req.query(), 'query');
  return c.json({ items: await stats.hardest(c.env.DB, c.get('user'), q.limit) });
});

statsRoutes.get('/motivation', async (c) => c.json(await motivation.overview(c.env.DB, c.get('user'), Date.now())));

/** Regaty: wszyscy z kontem widzą swoje imiona i kilometry, nic więcej. */
statsRoutes.get('/race', async (c) => c.json(await race(c.env.DB, c.get('user'), Date.now())));
