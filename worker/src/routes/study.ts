/** Sesje nauki: kolejka, odpowiedzi, podsumowanie — jak app/routers/study.py. */
import { Hono } from 'hono';
import type { AppEnv, CurrentUser } from '../env';
import { all, bool, first, iso, json, run, uuid } from '../db';
import { conflict, notFound, unprocessable } from '../http';
import { isUuid, jsonBody, normalizeUuid, parse } from '../validate';
import { requireUser } from '../auth';
import { loadCatalog } from '../services/catalog';
import * as grader from '../services/grader';
import * as motivation from '../services/motivation';
import * as sched from '../services/scheduler';
import type { StateRow } from '../services/scheduler';
import * as stats from '../services/stats';
import { planDict } from '../services/catchUp';
import { buildSession, queueCountsSql, type Task } from '../services/taskBuilder';
import { isConfigured as aiConfigured } from '../services/ai';
import { synthesizeForItems } from '../services/voiceLibrary';
import { pyRound } from '../services/fsrs';
import { logError } from '../log';

export const study = new Hono<AppEnv>();
study.use('*', requireUser);

interface SessionRow {
  id: string;
  user_id: string;
  started_at: string;
  finished_at: string | null;
  planned_count: number;
  completed_count: number;
  correct_count: number;
  deck_ids: string | null;
  payload: string;
}

function sessionId(raw: string): string {
  if (!isUuid(raw)) throw notFound('SESSION_NOT_FOUND', 'Nie ma takiej sesji.');
  return normalizeUuid(raw);
}

async function sessionOr404(db: D1Database, user: CurrentUser, id: string): Promise<SessionRow> {
  const session = await first<SessionRow>(db, 'SELECT * FROM study_sessions WHERE id = ?', id);
  if (!session || session.user_id !== user.id) throw notFound('SESSION_NOT_FOUND', 'Nie ma takiej sesji.');
  return session;
}

const tasksOf = (session: SessionRow): Task[] => json<{ tasks?: Task[] }>(session.payload, {}).tasks ?? [];

/** Klient nigdy nie dostaje `answer_index` — ocena idzie po stronie serwera. */
const publicTasks = (tasks: Task[]) =>
  tasks.map((t) => {
    const { answer_index: _hidden, ...rest } = t as Task & { answer_index?: number };
    return rest;
  });

study.get('/queue/summary', async (c) => {
  const user = c.get('user');
  const now = Date.now();
  const counts = await queueCountsSql(c.env.DB, user, now, true);
  const [today, streak] = await Promise.all([
    stats.todayStat(c.env.DB, user, now),
    stats.streak(c.env.DB, user, stats.localDay(user, now)),
  ]);
  return c.json({
    due: counts.due,
    new_available: counts.new_available,
    done_today: today ? today.reviews_count : 0,
    goal: user.settings.daily_goal,
    goal_met: Boolean(today && today.goal_met),
    streak,
    next_due_at: counts.next_due_at,
    catch_up: counts.catch_up ? planDict(counts.catch_up) : null,
  });
});

const SessionCreateIn = {
  deck_ids: { t: 'list' as const, of: { t: 'uuid' as const }, opt: true, nullable: true },
  new_limit: { t: 'int' as const, ge: 0, le: 100, opt: true, nullable: true },
  review_limit: { t: 'int' as const, ge: 1, le: 500, opt: true, nullable: true },
  modes: { t: 'list' as const, of: { t: 'str' as const }, opt: true, nullable: true },
};

study.post('/sessions', async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const body = parse<any>(SessionCreateIn, await jsonBody(c.req.raw));
  const open = await first<{ id: string }>(
    db,
    'SELECT id FROM study_sessions WHERE user_id = ? AND finished_at IS NULL LIMIT 1',
    user.id,
  );
  if (open) {
    throw conflict('SESSION_ALREADY_OPEN', 'Masz nieukończoną sesję. Dokończ ją albo przerwij.', { session_id: open.id });
  }
  const now = Date.now();
  const catalog = await loadCatalog(db);
  const { tasks, resolvedDecks } = await buildSession(db, catalog, user, {
    deckIds: body.deck_ids ?? null,
    newLimit: body.new_limit ?? null,
    reviewLimit: body.review_limit ?? null,
    modes: body.modes ?? null,
    now,
    aiConfigured: aiConfigured(c.env),
  });
  if (!tasks.length) {
    throw unprocessable('NOTHING_TO_STUDY', 'Na teraz nie ma czego powtarzać. Wróć później albo dodaj nowe pozycje.');
  }
  const id = uuid();
  const startedAt = iso(now);
  await run(
    db,
    `INSERT INTO study_sessions (id, user_id, started_at, planned_count, completed_count, correct_count, deck_ids, payload)
     VALUES (?, ?, ?, ?, 0, 0, ?, ?)`,
    id,
    user.id,
    startedAt,
    tasks.length,
    resolvedDecks && resolvedDecks.length ? JSON.stringify(resolvedDecks) : null,
    JSON.stringify({ tasks }),
  );
  // Świeży materiał sam dostaje głos z ustawień — dogrywane po odpowiedzi.
  c.executionCtx.waitUntil(
    synthesizeForItems(c.env, tasks.map((t) => t.item_id), user.settings.tts_voice).catch((e) => logError('Dogrywanie nagrań', e)),
  );
  return c.json({ id, started_at: startedAt, planned_count: tasks.length, completed_count: 0, tasks: publicTasks(tasks) }, 201);
});

study.get('/sessions/active', async (c) => {
  const user = c.get('user');
  const session = await first<SessionRow>(
    c.env.DB,
    'SELECT * FROM study_sessions WHERE user_id = ? AND finished_at IS NULL ORDER BY started_at DESC LIMIT 1',
    user.id,
  );
  if (!session) return c.json(null);
  const answered = new Set(
    (await all<{ q: number }>(c.env.DB, 'SELECT question_index AS q FROM reviews WHERE session_id = ?', session.id)).map((r) => r.q),
  );
  return c.json({
    id: session.id,
    started_at: session.started_at,
    planned_count: session.planned_count,
    completed_count: session.completed_count,
    tasks: publicTasks(tasksOf(session).filter((t) => !answered.has(t.index))),
  });
});

interface Outcome {
  itemId: string;
  direction: string;
  isCorrect: boolean;
  rating: number;
  userAnswer: string | null;
}

function gradeAnswer(task: Task, answer: any, accentStrict: boolean) {
  const mode = task.mode;
  const one = (isCorrect: boolean, rating: number, userAnswer: string | null = null): Outcome[] => [
    { itemId: task.item_id, direction: task.direction, isCorrect, rating, userAnswer },
  ];
  if (mode === 'matching') {
    const known = new Map(((task.pairs as any[]) ?? []).map((p) => [p.item_id, p]));
    const outcomes: Outcome[] = [];
    for (const pair of answer.pairs ?? []) {
      if (!known.has(pair.item_id)) throw unprocessable('UNKNOWN_PAIR', 'Ta para nie należy do tego pytania.', { item_id: pair.item_id });
      outcomes.push({
        itemId: pair.item_id,
        direction: 'recognition',
        isCorrect: pair.is_correct,
        rating: sched.ratingFromOutcome(pair.is_correct, answer.elapsed_ms),
        userAnswer: null,
      });
    }
    return { outcomes, correctAnswer: (task.pl as string) ?? '', match: null, diff: null };
  }
  if (mode === 'mcq_pt_pl' || mode === 'mcq_pl_pt') {
    const options = (task.options as string[]) ?? [];
    const answerIndex = task.answer_index as number | undefined;
    const correctText = answerIndex !== undefined && answerIndex !== null && options.length ? options[answerIndex] : (task.pl as string);
    const picked =
      answer.selected_index !== undefined && answer.selected_index !== null && answer.selected_index >= 0 && answer.selected_index < options.length
        ? options[answer.selected_index]
        : null;
    const isCorrect = answer.selected_index !== undefined && answer.selected_index !== null && answer.selected_index === answerIndex;
    return { outcomes: one(isCorrect, sched.ratingFromOutcome(isCorrect, answer.elapsed_ms), picked), correctAnswer: correctText, match: null, diff: null };
  }
  if (mode === 'typing' || mode === 'cloze' || mode === 'word_bank') {
    const expected = (task.expected as string) || (task.pt as string) || '';
    const given = answer.user_answer ?? '';
    const result = grader.grade(given, expected, [...((task.alternatives as string[]) ?? [])], accentStrict);
    const rating = sched.ratingFromOutcome(result.isCorrect, answer.elapsed_ms, result.partial);
    return {
      outcomes: one(result.isCorrect, rating, given),
      correctAnswer: expected,
      match: result.match,
      diff: !result.isCorrect || result.partial ? grader.diffHint(given, expected) : null,
    };
  }
  if (mode === 'translate_ai') {
    const rating = answer.rating || sched.GOOD;
    return {
      outcomes: one(rating > sched.AGAIN, rating, answer.user_answer ?? null),
      correctAnswer: (task.expected as string) || (task.pt as string) || '',
      match: null,
      diff: null,
    };
  }
  const rating = answer.rating || sched.GOOD;
  return { outcomes: one(rating > sched.AGAIN, rating), correctAnswer: (task.back as string) || (task.pl as string) || '', match: null, diff: null };
}

const AnswersIn = {
  answers: {
    t: 'list' as const,
    min: 1,
    max: 200,
    of: {
      t: 'obj' as const,
      shape: {
        index: { t: 'int' as const, ge: 0 },
        rating: { t: 'int' as const, ge: 1, le: 4, opt: true, nullable: true },
        selected_index: { t: 'int' as const, ge: 0, opt: true, nullable: true },
        user_answer: { t: 'str' as const, max: 500, opt: true, nullable: true },
        pairs: {
          t: 'list' as const,
          max: 20,
          opt: true,
          nullable: true,
          of: { t: 'obj' as const, shape: { item_id: { t: 'uuid' as const }, is_correct: { t: 'bool' as const } } },
        },
        elapsed_ms: { t: 'int' as const, ge: 0, le: 600_000, def: 0 },
      },
    },
  },
};

const STATE_UPSERT = `INSERT INTO user_item_state
  (user_id, item_id, direction, state, stability, difficulty, due, last_review_at, reps, correct_reps, lapses, step, suspended)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT (user_id, item_id, direction) DO UPDATE SET
    state = excluded.state, stability = excluded.stability, difficulty = excluded.difficulty, due = excluded.due,
    last_review_at = excluded.last_review_at, reps = excluded.reps, correct_reps = excluded.correct_reps,
    lapses = excluded.lapses, step = excluded.step`;

study.post('/sessions/:id/answers', async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const session = await sessionOr404(db, user, sessionId(c.req.param('id')));
  const body = parse<any>(AnswersIn, await jsonBody(c.req.raw));
  const tasks = new Map(tasksOf(session).map((t) => [t.index, t]));
  const now = Date.now();
  const nowIso = iso(now);
  const retention = Number(user.settings.desired_retention);

  const [reviewRows, stateRows] = await db.batch([
    db.prepare('SELECT * FROM reviews WHERE session_id = ?').bind(session.id),
    db.prepare('SELECT * FROM user_item_state WHERE user_id = ?').bind(user.id),
  ]);
  const already = new Map<number, any[]>();
  for (const review of (reviewRows.results ?? []) as any[]) {
    (already.get(review.question_index) ?? already.set(review.question_index, []).get(review.question_index)!).push(review);
  }
  const states = new Map<string, StateRow>(((stateRows.results ?? []) as StateRow[]).map((s) => [`${s.item_id}|${s.direction}`, s]));

  const results: any[] = [];
  const writes: D1PreparedStatement[] = [];
  const touched = new Map<string, StateRow>();
  let newCards = 0;
  let seconds = 0;
  let fresh = 0;
  let correct = 0;
  let completedDelta = 0;
  let correctDelta = 0;

  for (const answer of body.answers) {
    const task = tasks.get(answer.index);
    if (!task) throw unprocessable('UNKNOWN_QUESTION', `Pytanie ${answer.index} nie należy do tej sesji.`);
    const previous = already.get(answer.index);
    if (previous) {
      const first = previous[0];
      const state = states.get(`${first.item_id}|${first.direction}`);
      const due = state ? state.due : nowIso;
      results.push({
        index: answer.index,
        is_correct: previous.every((r) => bool(r.is_correct)),
        rating: first.rating,
        correct_answer: (task.expected as string) || (task.back as string) || (task.pl as string) || '',
        next_due: due,
        next_due_label: sched.humanizeInterval(Date.parse(due) - now),
        match: null,
        diff: null,
        duplicate: true,
      });
      continue;
    }
    const graded = gradeAnswer(task, answer, bool(user.settings.accent_strict));
    if (!graded.outcomes.length) throw unprocessable('EMPTY_ANSWER', 'Odpowiedź nie zawiera nic do zapisania.');
    let lastDue = nowIso;
    const written: any[] = [];
    for (const outcome of graded.outcomes) {
      const key = `${outcome.itemId}|${outcome.direction}`;
      let state = states.get(key);
      if (!state) {
        state = {
          user_id: user.id,
          item_id: outcome.itemId,
          direction: outcome.direction,
          state: 'new',
          stability: null,
          difficulty: null,
          due: nowIso,
          last_review_at: null,
          reps: 0,
          correct_reps: 0,
          lapses: 0,
          step: null,
          suspended: 0,
        };
        states.set(key, state);
        newCards += 1;
      }
      sched.review(state, outcome.rating, retention, now);
      touched.set(key, state);
      lastDue = state.due;
      const review = { item_id: outcome.itemId, direction: outcome.direction, is_correct: outcome.isCorrect, rating: outcome.rating };
      writes.push(
        db
          .prepare(
            `INSERT INTO reviews (user_id, item_id, direction, session_id, question_index, mode, rating, is_correct, user_answer, elapsed_ms, stability_after, reviewed_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(user.id, outcome.itemId, outcome.direction, session.id, answer.index, task.mode, outcome.rating, outcome.isCorrect ? 1 : 0,
            outcome.userAnswer, answer.elapsed_ms, state.stability, nowIso),
      );
      written.push(review);
    }
    completedDelta += written.length;
    correctDelta += graded.outcomes.filter((o) => o.isCorrect).length;
    seconds += pyRound(answer.elapsed_ms / 1000);
    already.set(answer.index, written);
    fresh += written.length;
    correct += written.filter((r) => r.is_correct).length;
    results.push({
      index: answer.index,
      is_correct: graded.outcomes.every((o) => o.isCorrect),
      rating: Math.min(...graded.outcomes.map((o) => o.rating)),
      correct_answer: graded.correctAnswer,
      next_due: lastDue,
      next_due_label: sched.humanizeInterval(Date.parse(lastDue) - now),
      match: graded.match,
      diff: graded.diff,
      duplicate: false,
    });
  }

  for (const s of touched.values()) {
    writes.push(
      db.prepare(STATE_UPSERT).bind(s.user_id, s.item_id, s.direction, s.state, s.stability, s.difficulty, s.due, s.last_review_at,
        s.reps, s.correct_reps, s.lapses, s.step, s.suspended ? 1 : 0),
    );
  }
  if (completedDelta) {
    writes.push(
      db.prepare('UPDATE study_sessions SET completed_count = completed_count + ?, correct_count = correct_count + ? WHERE id = ?')
        .bind(completedDelta, correctDelta, session.id),
    );
  }
  if (fresh) writes.push(stats.recordActivityStmt(db, user, now, { reviews: fresh, newCards, correct, seconds }));
  if (writes.length) {
    try {
      await db.batch(writes);
    } catch (exc) {
      if (String(exc).includes('UNIQUE')) throw conflict('ANSWER_ALREADY_RECORDED', 'Ta odpowiedź została już zapisana.');
      throw exc;
    }
  }
  return c.json({ results });
});

study.post('/sessions/:id/finish', async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const session = await sessionOr404(db, user, sessionId(c.req.param('id')));
  const now = Date.now();
  if (session.finished_at === null) await run(db, 'UPDATE study_sessions SET finished_at = ? WHERE id = ?', iso(now), session.id);
  const tasks = new Map(tasksOf(session).map((t) => [t.index, t]));
  const reviews = await all<any>(db, 'SELECT * FROM reviews WHERE session_id = ? ORDER BY question_index, id', session.id);
  const mistakes = reviews
    .filter((r) => !bool(r.is_correct))
    .map((r) => {
      const task = r.question_index !== null ? (tasks.get(r.question_index) ?? ({} as Task)) : ({} as Task);
      // Rozgrzewka to jedno pytanie o kilka słów — liczy się to, na którym była pomyłka.
      const word = ((task.pairs as { item_id: string; pt: string; pl: string }[] | undefined) ?? []).find((p) => p.item_id === r.item_id) ?? task;
      return { item_id: r.item_id, pt: (word.pt as string) ?? '', pl: (word.pl as string) ?? '', user_answer: r.user_answer, mode: r.mode };
    });
  const answeredIdx = new Set(reviews.map((r) => r.question_index));
  const newCount = [...tasks.values()].filter((t) => t.is_new && answeredIdx.has(t.index)).length;
  const seconds = Math.floor(reviews.reduce((s, r) => s + r.elapsed_ms, 0) / 1000);
  const completed = reviews.length;
  const correct = reviews.filter((r) => bool(r.is_correct)).length;

  const [today, streak, counts] = await Promise.all([
    stats.todayStat(db, user, now),
    stats.streak(db, user, stats.localDay(user, now)),
    queueCountsSql(db, user, now),
  ]);
  const goal = user.settings.daily_goal;
  return c.json({
    session_id: session.id,
    completed_count: completed,
    correct_count: correct,
    accuracy: completed ? stats.round1((correct / completed) * 100) : 0.0,
    new_count: newCount,
    seconds,
    streak,
    goal_met: Boolean(today && today.goal_met),
    done_today: today ? today.reviews_count : 0,
    goal,
    next_due_count: counts.due,
    xp_gained: motivation.sessionXp(completed, correct, Boolean(today && today.goal_met && today.reviews_count - completed < goal)),
    mistakes,
  });
});

study.post('/sessions/:id/abandon', async (c) => {
  const user = c.get('user');
  const session = await sessionOr404(c.env.DB, user, sessionId(c.req.param('id')));
  if (session.finished_at === null) await run(c.env.DB, 'UPDATE study_sessions SET finished_at = ? WHERE id = ?', iso(), session.id);
  return c.body(null, 204);
});

function itemId(raw: string) {
  if (!isUuid(raw)) throw notFound('CARD_NOT_FOUND', 'Nie uczysz się jeszcze tej pozycji.');
  return normalizeUuid(raw);
}

study.post('/items/:id/suspend', async (c) => {
  const user = c.get('user');
  const id = itemId(c.req.param('id'));
  const states = await all<{ suspended: number }>(
    c.env.DB,
    'SELECT suspended FROM user_item_state WHERE user_id = ? AND item_id = ? ORDER BY direction DESC',
    user.id,
    id,
  );
  if (!states.length) throw notFound('CARD_NOT_FOUND', 'Nie uczysz się jeszcze tej pozycji.');
  await run(c.env.DB, 'UPDATE user_item_state SET suspended = 1 - suspended WHERE user_id = ? AND item_id = ?', user.id, id);
  return c.json({ suspended: !bool(states[0].suspended) });
});

study.post('/items/:id/reset', async (c) => {
  const user = c.get('user');
  await run(c.env.DB, 'DELETE FROM user_item_state WHERE user_id = ? AND item_id = ?', user.id, itemId(c.req.param('id')));
  return c.body(null, 204);
});
