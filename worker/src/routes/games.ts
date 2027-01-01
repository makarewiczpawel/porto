/** Gry na słowach, które uczeń już zaczął. Wynik nie rusza harmonogramu powtórek. */
import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { all, first, iso } from '../db';
import { requireUser } from '../auth';
import { logError } from '../log';
import { jsonBody, parse } from '../validate';
import { displayPt, loadItems, shuffle } from '../services/catalog';
import * as motivation from '../services/motivation';
import { roundKm } from '../services/race';
import { doneOn, localDay, recordActivityStmt, todayStat } from '../services/stats';
import * as tts from '../services/tts';
import { audioIndex } from '../services/voiceLibrary';

export const gamesRoutes = new Hono<AppEnv>();
gamesRoutes.use('*', requireUser);

export const GAMES = ['pary', 'lodzie', 'kafelki', 'szybko', 'zdania'];

/** Słowa, na których pada najwięcej pomyłek: co najmniej jedna, najgorsze najpierw. */
const HARD_WORDS = `
  SELECT r.item_id AS id FROM reviews r
    JOIN items i ON i.id = r.item_id AND i.type = 'word' AND i.verified = 1
    JOIN user_item_state s ON s.item_id = r.item_id AND s.user_id = r.user_id AND s.direction = 'recognition' AND s.suspended = 0
   WHERE r.user_id = ? AND r.reviewed_at >= strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-60 days')
   GROUP BY r.item_id HAVING sum(r.is_correct = 0) > 0
   ORDER BY avg(r.is_correct), sum(r.is_correct = 0) DESC LIMIT ?`;

/**
 * Słowa do jednej rundy: najpierw te świeże i te, na których zdarzały się
 * pomyłki, a gdy zaczętych jest za mało — dobierane z poziomu A1.
 */
gamesRoutes.get('/words', async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const q = parse<any>(
    { count: { t: 'int', ge: 6, le: 60, def: 24 }, focus: { t: 'str', values: ['all', 'hard'], def: 'all' } },
    c.req.query(),
    'query',
  );
  const hard = q.focus === 'hard';
  const started = await all<{ id: string }>(
    db,
    hard
      ? HARD_WORDS
      : `SELECT i.id FROM items i JOIN user_item_state s ON s.item_id = i.id
      WHERE s.user_id = ? AND s.direction = 'recognition' AND s.suspended = 0 AND i.type = 'word' AND i.verified = 1
      ORDER BY (abs(random()) % 100) + CASE WHEN s.lapses > 0 OR coalesce(s.stability, 0) < 10 THEN 0 ELSE 40 END
      LIMIT ?`,
    user.id,
    q.count + 12,
  );
  const ids = started.map((r) => r.id);
  // Trening trudnych słów nie dobiera łatwych — wtedy przestałby nim być.
  if (!hard && ids.length < q.count) {
    const extra = await all<{ id: string }>(
      db,
      `SELECT id FROM items WHERE type = 'word' AND verified = 1 AND cefr_level = 'A1'
         AND id NOT IN (SELECT value FROM json_each(?)) ORDER BY random() LIMIT ?`,
      JSON.stringify(ids),
      q.count + 12 - ids.length,
    );
    ids.push(...extra.map((r) => r.id));
  }
  const byId = new Map((await loadItems(db, ids)).map((item) => [item.id, item]));
  // Dwa słowa o tym samym znaczeniu w jednej rundzie to pytanie bez dobrej odpowiedzi.
  const seen = new Set<string>();
  const picked = [];
  for (const id of ids) {
    const item = byId.get(id);
    if (!item || picked.length >= q.count) continue;
    const keys = [`pt:${item.pt.toLowerCase()}`, ...item.pl.toLowerCase().split(/[,;]/).map((m) => `pl:${m.trim()}`)];
    if (keys.some((key) => seen.has(key))) continue;
    keys.forEach((key) => seen.add(key));
    picked.push(item);
  }
  const voice = user.settings.tts_voice;
  let audio = await audioIndex(db, picked, voice, false);
  const missing = picked.filter((item) => !audio.get(item.id)?.pt).map(displayPt);
  if (missing.length && tts.isConfigured(c.env)) {
    try {
      if (await tts.speakMany(c.env, missing, voice)) audio = await audioIndex(db, picked, voice, false);
    } catch (exc) {
      // Bez nagrań gra działa dalej — po prostu ciszej.
      if (!(exc instanceof tts.TTSError)) throw exc;
      logError('Nagrania do gry nie powstały', exc);
    }
  }
  return c.json({
    known: started.length,
    words: shuffle(picked).map((item) => ({
      id: item.id,
      pt: item.pt,
      display_pt: displayPt(item),
      pl: item.pl,
      article: item.article,
      gender: item.gender,
      audio: audio.get(item.id)?.pt ?? null,
      example: item.examples.length
        ? { pt: item.examples[0].pt, pl: item.examples[0].pl, audio: audio.get(item.id)?.example ?? null }
        : null,
    })),
  });
});

gamesRoutes.get('/summary', async (c) => {
  const rows = await all<{ game: string; best: number; played: number }>(
    c.env.DB,
    'SELECT game, max(score) AS best, count(*) AS played FROM game_rounds WHERE user_id = ? GROUP BY game',
    c.get('user').id,
  );
  return c.json({ games: Object.fromEntries(rows.map((r) => [r.game, { best: r.best, played: r.played }])) });
});

gamesRoutes.post('/rounds', async (c) => {
  const user = c.get('user');
  const body = parse<any>(
    {
      id: { t: 'uuid' },
      game: { t: 'str', values: GAMES },
      score: { t: 'int', ge: 0, le: 100_000 },
      correct: { t: 'int', ge: 0, le: 200 },
      wrong: { t: 'int', ge: 0, le: 200 },
    },
    await jsonBody(c.req.raw),
  );
  const previous = await first<{ best: number | null }>(
    c.env.DB,
    'SELECT max(score) AS best FROM game_rounds WHERE user_id = ? AND game = ? AND id <> ?',
    user.id,
    body.game,
    body.id,
  );
  const now = Date.now();
  // Runda najpierw, dzień po niej: cel dnia liczy się już z tą rundą.
  await c.env.DB.batch([
    c.env.DB.prepare(
      'INSERT OR IGNORE INTO game_rounds (id, user_id, date, game, score, correct, wrong, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    ).bind(body.id, user.id, localDay(user, now), body.game, body.score, body.correct, body.wrong, iso(now)),
    recordActivityStmt(c.env.DB, user, now, {}),
  ]);
  const [today, km] = await Promise.all([
    todayStat(c.env.DB, user, now),
    roundKm(c.env.DB, user.id, Math.max(body.correct - body.wrong, 0), now),
  ]);
  const best = previous?.best ?? null;
  return c.json({
    xp_gained: motivation.gameXp(body.correct, body.wrong),
    best: Math.max(best ?? 0, body.score),
    record: best !== null && body.score > best,
    km,
    done_today: doneOn(today),
    goal: user.settings.daily_goal,
    goal_met: Boolean(today?.goal_met),
  });
});
