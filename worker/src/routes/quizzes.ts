/** Quizy i test poziomujący — jak app/routers/quizzes.py. */
import { Hono } from 'hono';
import type { AppEnv, CurrentUser } from '../env';
import { all, bool, first, iso, json, run, uuid } from '../db';
import { conflict, notFound, unprocessable } from '../http';
import { isUuid, jsonBody, normalizeUuid, parse } from '../validate';
import { requireUser } from '../auth';
import { loadCatalog } from '../services/catalog';
import * as grader from '../services/grader';
import { buildQuiz, type Task } from '../services/taskBuilder';
import { isConfigured as aiConfigured } from '../services/ai';
import { round1 } from '../services/stats';
import { pyRound } from '../services/fsrs';

export const quizzes = new Hono<AppEnv>();
quizzes.use('*', requireUser);

const DEFAULT_MODES = ['mcq_pt_pl', 'mcq_pl_pt', 'typing'];
const PLACEMENT_PLAN: [string, number][] = [['A1', 12], ['A2', 10], ['B1', 8]];
const PLACEMENT_NAME = 'Test poziomujący';
const PLACEMENT_PASS = 70;
const PLACEMENT_INTERVAL_DAYS = 3;

function publicQuestions(questions: Task[]) {
  return questions.map((q) => {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(q)) if (!['answer_index', 'expected', 'alternatives', 'back'].includes(k)) clean[k] = v;
    if (['typing', 'cloze', 'word_bank'].includes(q.mode)) {
      delete clean.pt;
      const audio = { ...((clean.audio as Record<string, string>) ?? {}) };
      delete audio.pt;
      delete audio.pt_slow;
      clean.audio = audio;
    }
    if (q.mode === 'listening') delete clean.pt;
    return clean;
  });
}

interface AttemptRow {
  id: string;
  quiz_id: string | null;
  user_id: string;
  name: string;
  started_at: string;
  finished_at: string | null;
  score: number | null;
  questions: string;
}

async function attemptOr404(db: D1Database, user: CurrentUser, raw: string): Promise<AttemptRow> {
  const id = isUuid(raw) ? normalizeUuid(raw) : null;
  const attempt = id ? await first<AttemptRow>(db, 'SELECT * FROM quiz_attempts WHERE id = ?', id) : null;
  if (!attempt || attempt.user_id !== user.id) throw notFound('ATTEMPT_NOT_FOUND', 'Nie ma takiego podejścia.');
  return attempt;
}
const questionsOf = (a: AttemptRow) => json<{ questions?: Task[]; placement?: boolean }>(a.questions, {});

async function start(
  c: any,
  user: CurrentUser,
  opts: { name: string; count: number; deckIds: string[] | null; level: string | null; modes: string[] | null; quizId?: string | null },
) {
  const db = c.env.DB as D1Database;
  const catalog = await loadCatalog(db);
  const tasks = await buildQuiz(db, catalog, user, {
    count: opts.count,
    deckIds: opts.deckIds,
    level: opts.level,
    modes: opts.modes,
    aiConfigured: aiConfigured(c.env),
  });
  if (!tasks.length) throw unprocessable('NOT_ENOUGH_ITEMS', 'Za mało pozycji, żeby ułożyć ten test. Poluzuj filtry.');
  const attempt = { id: uuid(), started_at: iso(), name: opts.name, questions: tasks };
  await run(
    db,
    'INSERT INTO quiz_attempts (id, quiz_id, user_id, name, started_at, questions) VALUES (?, ?, ?, ?, ?, ?)',
    attempt.id,
    opts.quizId ?? null,
    user.id,
    opts.name,
    attempt.started_at,
    JSON.stringify({ questions: tasks }),
  );
  return attempt;
}

quizzes.get('/', async (c) => {
  const user = c.get('user');
  const rows = await all<any>(
    c.env.DB,
    `SELECT q.*, (SELECT a.score FROM quiz_attempts a WHERE a.quiz_id = q.id AND a.finished_at IS NOT NULL
                   ORDER BY a.finished_at DESC LIMIT 1) AS last_score
       FROM quizzes q WHERE q.owner_id = ? ORDER BY q.created_at DESC`,
    user.id,
  );
  return c.json(
    rows.map((q) => ({
      id: q.id,
      name: q.name,
      config: json(q.config, {}),
      created_at: q.created_at,
      last_score: q.last_score !== null && q.last_score !== undefined ? Number(q.last_score) : null,
    })),
  );
});

quizzes.post('/', async (c) => {
  const user = c.get('user');
  const body = parse<any>(
    {
      name: { t: 'str', min: 1, max: 120 },
      deck_ids: { t: 'list', of: { t: 'uuid' }, opt: true, nullable: true },
      cefr_level: { t: 'str', max: 2, opt: true, nullable: true },
      count: { t: 'int', ge: 3, le: 100, def: 10 },
      modes: { t: 'list', of: { t: 'str' }, opt: true, nullable: true },
      time_limit_s: { t: 'int', ge: 30, le: 3600, opt: true, nullable: true },
    },
    await jsonBody(c.req.raw),
  );
  const quiz = {
    id: uuid(),
    name: body.name,
    config: {
      deck_ids: body.deck_ids ?? [],
      cefr_level: body.cefr_level ?? null,
      count: body.count,
      modes: body.modes && body.modes.length ? body.modes : DEFAULT_MODES,
      time_limit_s: body.time_limit_s ?? null,
    },
    created_at: iso(),
  };
  await run(c.env.DB, 'INSERT INTO quizzes (id, owner_id, name, config, created_at) VALUES (?, ?, ?, ?, ?)', quiz.id, user.id, quiz.name, JSON.stringify(quiz.config), quiz.created_at);
  return c.json({ ...quiz, last_score: null }, 201);
});

quizzes.delete('/:id{[0-9a-fA-F-]{32,36}}', async (c) => {
  const user = c.get('user');
  const id = normalizeUuid(c.req.param('id'));
  const quiz = await first<{ owner_id: string }>(c.env.DB, 'SELECT owner_id FROM quizzes WHERE id = ?', id);
  if (!quiz || quiz.owner_id !== user.id) throw notFound('QUIZ_NOT_FOUND', 'Nie ma takiego testu.');
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM quiz_answers WHERE attempt_id IN (SELECT id FROM quiz_attempts WHERE quiz_id = ?)').bind(id),
    c.env.DB.prepare('DELETE FROM quiz_attempts WHERE quiz_id = ?').bind(id),
    c.env.DB.prepare('DELETE FROM quizzes WHERE id = ?').bind(id),
  ]);
  return c.body(null, 204);
});

quizzes.post('/placement', async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const catalog = await loadCatalog(db);
  const questions: Task[] = [];
  for (const [level, count] of PLACEMENT_PLAN) {
    for (const task of await buildQuiz(db, catalog, user, { count, level, modes: ['mcq_pt_pl'], aiConfigured: aiConfigured(c.env) })) {
      questions.push({ ...task, level });
    }
  }
  if (questions.length < 10) throw unprocessable('NOT_ENOUGH_ITEMS', 'Za mało pozycji w bazie, żeby ułożyć test poziomujący.');
  questions.forEach((q, i) => (q.index = i));
  const id = uuid();
  const startedAt = iso();
  await run(db, 'INSERT INTO quiz_attempts (id, user_id, name, started_at, questions) VALUES (?, ?, ?, ?, ?)', id, user.id, PLACEMENT_NAME,
    startedAt, JSON.stringify({ questions, placement: true }));
  return c.json({ id, name: PLACEMENT_NAME, started_at: startedAt, time_limit_s: null, questions: publicQuestions(questions) }, 201);
});

quizzes.post('/attempts/:id/placement-result', async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const attempt = await attemptOr404(db, user, c.req.param('id'));
  const data = questionsOf(attempt);
  if (!data.placement) throw unprocessable('NOT_A_PLACEMENT', 'To podejście nie jest testem poziomującym.');
  const questions = new Map((data.questions ?? []).map((q) => [q.index, q]));
  const answers = await all<any>(db, 'SELECT * FROM quiz_answers WHERE attempt_id = ?', attempt.id);
  const now = Date.now();
  const perLevel = new Map<string, { asked: number; correct: number }>(PLACEMENT_PLAN.map(([l]) => [l, { asked: 0, correct: 0 }]));
  for (const q of questions.values()) {
    const level = (q.level as string) ?? 'A1';
    if (!perLevel.has(level)) perLevel.set(level, { asked: 0, correct: 0 });
    perLevel.get(level)!.asked += 1;
  }
  const existing = new Set(
    (await all<{ item_id: string }>(db, "SELECT item_id FROM user_item_state WHERE user_id = ? AND direction = 'recognition'", user.id)).map((r) => r.item_id),
  );
  const writes: D1PreparedStatement[] = [];
  let known = 0;
  for (const answer of answers) {
    const q = questions.get(answer.question_index);
    if (!q || !bool(answer.is_correct)) continue;
    perLevel.get((q.level as string) ?? 'A1')!.correct += 1;
    if (existing.has(q.item_id)) continue;
    existing.add(q.item_id);
    writes.push(
      db.prepare(
        `INSERT OR IGNORE INTO user_item_state (user_id, item_id, direction, state, due, stability, difficulty, reps, correct_reps, lapses, suspended)
         VALUES (?, ?, 'recognition', 'review', ?, ?, 5.0, 1, 1, 0, 0)`,
      ).bind(user.id, q.item_id, iso(now + PLACEMENT_INTERVAL_DAYS * 86_400_000), PLACEMENT_INTERVAL_DAYS),
    );
    known += 1;
  }
  const scores: Record<string, number> = {};
  for (const [level, d] of perLevel) scores[level] = d.asked ? pyRound((d.correct / d.asked) * 100) : 0;
  let suggested = PLACEMENT_PLAN[PLACEMENT_PLAN.length - 1][0];
  for (const [level] of PLACEMENT_PLAN) {
    if ((scores[level] ?? 0) < PLACEMENT_PASS) {
      suggested = level;
      break;
    }
  }
  let score = attempt.score;
  if (attempt.finished_at === null) {
    const total = [...perLevel.values()].reduce((s, d) => s + d.asked, 0);
    const got = [...perLevel.values()].reduce((s, d) => s + d.correct, 0);
    score = total ? round1((got / total) * 100) : 0.0;
    writes.push(db.prepare('UPDATE quiz_attempts SET finished_at = ?, score = ? WHERE id = ?').bind(iso(now), score, attempt.id));
  }
  if (writes.length) await db.batch(writes);
  return c.json({ known_marked: known, suggested_level: suggested, by_level: scores, score: Number(score ?? 0) });
});

const QuickIn = {
  count: { t: 'int' as const, ge: 3, le: 50, def: 10 },
  deck_ids: { t: 'list' as const, of: { t: 'uuid' as const }, opt: true, nullable: true },
  cefr_level: { t: 'str' as const, max: 2, opt: true, nullable: true },
  modes: { t: 'list' as const, of: { t: 'str' as const }, opt: true, nullable: true },
  time_limit_s: { t: 'int' as const, ge: 30, le: 3600, opt: true, nullable: true },
};

quizzes.post('/quick', async (c) => {
  const user = c.get('user');
  const body = parse<any>(QuickIn, await jsonBody(c.req.raw));
  const attempt = await start(c, user, {
    name: 'Szybki quiz',
    count: body.count,
    deckIds: body.deck_ids ?? null,
    level: body.cefr_level ?? null,
    modes: body.modes && body.modes.length ? body.modes : DEFAULT_MODES,
  });
  return c.json(
    { id: attempt.id, name: attempt.name, started_at: attempt.started_at, time_limit_s: body.time_limit_s ?? null, questions: publicQuestions(attempt.questions) },
    201,
  );
});

quizzes.post('/:id{[0-9a-fA-F-]{32,36}}/attempts', async (c) => {
  const user = c.get('user');
  const id = normalizeUuid(c.req.param('id'));
  const quiz = await first<any>(c.env.DB, 'SELECT * FROM quizzes WHERE id = ?', id);
  if (!quiz || quiz.owner_id !== user.id) throw notFound('QUIZ_NOT_FOUND', 'Nie ma takiego testu.');
  const config = json<any>(quiz.config, {});
  const attempt = await start(c, user, {
    name: quiz.name,
    count: Number(config.count ?? 10),
    deckIds: (config.deck_ids ?? []).length ? config.deck_ids : null,
    level: config.cefr_level ?? null,
    modes: config.modes && config.modes.length ? config.modes : DEFAULT_MODES,
    quizId: quiz.id,
  });
  return c.json(
    { id: attempt.id, name: attempt.name, started_at: attempt.started_at, time_limit_s: config.time_limit_s ?? null, questions: publicQuestions(attempt.questions) },
    201,
  );
});

quizzes.post('/attempts/:id/answers', async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const attempt = await attemptOr404(db, user, c.req.param('id'));
  const body = parse<any>(
    {
      answers: {
        t: 'list',
        min: 1,
        max: 100,
        of: {
          t: 'obj',
          shape: {
            index: { t: 'int', ge: 0 },
            selected_index: { t: 'int', ge: 0, opt: true, nullable: true },
            user_answer: { t: 'str', max: 500, opt: true, nullable: true },
            elapsed_ms: { t: 'int', ge: 0, le: 600_000, def: 0 },
          },
        },
      },
    },
    await jsonBody(c.req.raw),
  );
  if (attempt.finished_at !== null) throw conflict('ATTEMPT_FINISHED', 'To podejście jest już zakończone.');
  const questions = new Map((questionsOf(attempt).questions ?? []).map((q) => [q.index, q]));
  const seen = new Set((await all<{ q: number }>(db, 'SELECT question_index AS q FROM quiz_answers WHERE attempt_id = ?', attempt.id)).map((r) => r.q));
  const writes: D1PreparedStatement[] = [];
  const now = iso();
  for (const answer of body.answers) {
    const q = questions.get(answer.index);
    if (!q) throw unprocessable('UNKNOWN_QUESTION', `Pytanie ${answer.index} nie należy do tego testu.`);
    if (seen.has(answer.index)) continue;
    let picked: string | null;
    let isCorrect: boolean;
    let match: string | null = null;
    if (q.mode === 'mcq_pt_pl' || q.mode === 'mcq_pl_pt') {
      const options = (q.options as string[]) ?? [];
      const sel = answer.selected_index;
      picked = sel !== undefined && sel !== null && sel >= 0 && sel < options.length ? options[sel] : null;
      isCorrect = (sel ?? null) === ((q.answer_index as number) ?? null);
    } else {
      const expected = (q.expected as string) || (q.pt as string) || '';
      picked = answer.user_answer ?? '';
      const result = grader.grade(picked!, expected, [...((q.alternatives as string[]) ?? [])], bool(user.settings.accent_strict));
      isCorrect = result.isCorrect;
      match = result.match;
    }
    writes.push(
      db.prepare(
        `INSERT INTO quiz_answers (id, attempt_id, item_id, question_index, mode, user_answer, is_correct, match, elapsed_ms, answered_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(uuid(), attempt.id, q.item_id, answer.index, q.mode, picked, isCorrect ? 1 : 0, match, answer.elapsed_ms, now),
    );
    seen.add(answer.index);
  }
  if (writes.length) await db.batch(writes);
  return c.body(null, 204);
});

quizzes.post('/attempts/:id/submit', async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const attempt = await attemptOr404(db, user, c.req.param('id'));
  const questions = new Map((questionsOf(attempt).questions ?? []).map((q) => [q.index, q]));
  const answers = await all<any>(db, 'SELECT * FROM quiz_answers WHERE attempt_id = ? ORDER BY question_index', attempt.id);
  const total = questions.size;
  const correct = answers.filter((a) => bool(a.is_correct)).length;
  const score = total ? round1((correct / total) * 100) : 0.0;
  if (attempt.finished_at === null) await run(db, 'UPDATE quiz_attempts SET finished_at = ?, score = ? WHERE id = ?', iso(), score, attempt.id);
  const byIndex = new Map(answers.map((a) => [a.question_index, a]));
  const mistakes = [...questions.entries()]
    .sort((a, b) => a[0] - b[0])
    .filter(([index]) => !(byIndex.get(index) && bool(byIndex.get(index).is_correct)))
    .map(([index, q]) => {
      const answer = byIndex.get(index);
      return {
        item_id: q.item_id,
        pt: (q.pt as string) || (q.expected as string) || '',
        pl: (q.pl as string) ?? '',
        user_answer: answer ? answer.user_answer : null,
        mode: q.mode,
        skipped: !answer,
      };
    });
  const previous = await first<{ score: number }>(
    db,
    `SELECT score FROM quiz_attempts WHERE user_id = ? AND quiz_id = ? AND id != ? AND finished_at IS NOT NULL
      ORDER BY finished_at DESC LIMIT 1`,
    user.id,
    attempt.quiz_id,
    attempt.id,
  );
  return c.json({
    attempt_id: attempt.id,
    name: attempt.name,
    score,
    total,
    correct,
    seconds: Math.floor(answers.reduce((s, a) => s + a.elapsed_ms, 0) / 1000),
    previous_score: previous && previous.score !== null ? Number(previous.score) : null,
    mistakes,
  });
});

quizzes.post('/attempts/:id/to-reviews', async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const attempt = await attemptOr404(db, user, c.req.param('id'));
  const questions = questionsOf(attempt).questions ?? [];
  const answered = new Map(
    (await all<any>(db, 'SELECT question_index, is_correct FROM quiz_answers WHERE attempt_id = ?', attempt.id)).map((a) => [a.question_index, a]),
  );
  const tomorrow = iso(Date.now() + 16 * 3_600_000);
  const states = new Map(
    (await all<any>(db, "SELECT item_id, due FROM user_item_state WHERE user_id = ? AND direction = 'recognition'", user.id)).map((s) => [s.item_id, s]),
  );
  const items = new Set((await all<{ id: string }>(db, 'SELECT id FROM items')).map((r) => r.id));
  const writes: D1PreparedStatement[] = [];
  let touched = 0;
  const done = new Set<string>();
  for (const q of questions) {
    const answer = answered.get(q.index);
    if (answer && bool(answer.is_correct)) continue;
    if (!items.has(q.item_id) || done.has(q.item_id)) continue;
    const state = states.get(q.item_id);
    if (!state) {
      writes.push(
        db.prepare(
          `INSERT OR IGNORE INTO user_item_state (user_id, item_id, direction, state, due, reps, correct_reps, lapses, suspended)
           VALUES (?, ?, 'recognition', 'new', ?, 0, 0, 0, 0)`,
        ).bind(user.id, q.item_id, tomorrow),
      );
    } else if (state.due > tomorrow) {
      writes.push(db.prepare("UPDATE user_item_state SET due = ? WHERE user_id = ? AND item_id = ? AND direction = 'recognition'").bind(tomorrow, user.id, q.item_id));
    } else continue;
    done.add(q.item_id);
    touched += 1;
  }
  if (writes.length) await db.batch(writes);
  return c.json({ scheduled: touched });
});

quizzes.get('/attempts', async (c) => {
  const user = c.get('user');
  const limit = Math.min(Number(c.req.query('limit') ?? 20) || 20, 100);
  const rows = await all<AttemptRow>(
    c.env.DB,
    'SELECT * FROM quiz_attempts WHERE user_id = ? AND finished_at IS NOT NULL ORDER BY finished_at DESC LIMIT ?',
    user.id,
    limit,
  );
  return c.json(
    rows.map((row) => ({
      attempt_id: row.id,
      quiz_id: row.quiz_id,
      name: row.name,
      score: row.score !== null ? Number(row.score) : 0.0,
      finished_at: row.finished_at,
      total: (questionsOf(row).questions ?? []).length,
    })),
  );
});
