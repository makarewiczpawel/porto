/**
 * Plan nadrabiania po przerwie — przeniesione z app/services/catch_up.py.
 * Termin i punkt startu zapisane przy ustawieniach, żeby „nadrobione 84 z 290”
 * rosło z dnia na dzień, a nie liczyło się co rano od nowa.
 */
import type { CurrentUser } from '../env';
import { run } from '../db';
import { addDays, daysBetween } from '../time';
import { pyRound } from './fsrs';

export const BACKLOG_THRESHOLD = 60;
const COMFORT = 1.5;
const MIN_PORTION = 10;
const MIN_DAYS = 2;
const OVERRUN = 1.5;

export interface Plan {
  backlog: number;
  started_from: number;
  today: number;
  days_left: number;
  until: string;
  finished: boolean;
}

export const planDict = (plan: Plan) => ({
  backlog: plan.backlog,
  started_from: plan.started_from,
  done: Math.max(plan.started_from - plan.backlog, 0),
  today: plan.today,
  days_left: plan.days_left,
  until: plan.until,
  last_day: plan.backlog - plan.today <= BACKLOG_THRESHOLD,
  finished: plan.finished,
});

const comfortable = (goal: number, limit: number) => Math.max(MIN_PORTION, Math.min(pyRound(goal * COMFORT), limit));

function freshDeadline(due: number, goal: number, limit: number, today: string): [string, number] {
  const days = Math.max(MIN_DAYS, Math.ceil(due / comfortable(goal, limit)));
  return [addDays(today, days), days];
}

export async function refresh(db: D1Database, user: CurrentUser, due: number, today: string, record = true): Promise<Plan | null> {
  const settings = user.settings;
  let until = settings.catch_up_until;
  let startedFrom = settings.catch_up_from;
  const active = until !== null && startedFrom !== null && until >= today;

  if (due <= BACKLOG_THRESHOLD) {
    if (!active) return null;
    if (record) {
      await run(db, 'UPDATE user_settings SET catch_up_until = NULL, catch_up_from = NULL WHERE user_id = ?', user.id);
      settings.catch_up_until = null;
      settings.catch_up_from = null;
    }
    return { backlog: due, started_from: startedFrom!, today: due, days_left: 0, until: until!, finished: true };
  }

  const goal = settings.daily_goal;
  const limit = settings.review_limit;
  let daysLeft: number;
  if (active) {
    daysLeft = Math.max(daysBetween(today, until!), 1);
    const needed = Math.ceil(due / daysLeft);
    if (needed > limit || needed > comfortable(goal, limit) * OVERRUN) {
      [until, daysLeft] = freshDeadline(due, goal, limit, today);
      startedFrom = due;
    } else {
      startedFrom = Math.max(startedFrom!, due);
    }
  } else {
    [until, daysLeft] = freshDeadline(due, goal, limit, today);
    startedFrom = due;
  }
  if (record) {
    await run(db, 'UPDATE user_settings SET catch_up_until = ?, catch_up_from = ? WHERE user_id = ?', until, startedFrom, user.id);
    settings.catch_up_until = until;
    settings.catch_up_from = startedFrom;
  }
  return {
    backlog: due,
    started_from: startedFrom!,
    today: Math.min(Math.ceil(due / daysLeft), limit),
    days_left: daysLeft,
    until: until!,
    finished: false,
  };
}
