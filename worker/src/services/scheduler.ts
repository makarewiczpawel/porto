/** Opakowanie FSRS na wiersze `user_item_state` — jak app/services/scheduler.py. */
import { AGAIN, EASY, GOOD, HARD, Scheduler, newCard, pyRound, type Card, type Rating } from './fsrs';
import { iso, ms } from '../db';

export { AGAIN, HARD, GOOD, EASY };

export interface StateRow {
  user_id: string;
  item_id: string;
  direction: string;
  state: string;
  stability: number | null;
  difficulty: number | null;
  due: string;
  last_review_at: string | null;
  reps: number;
  correct_reps: number;
  lapses: number;
  step: number | null;
  suspended: number | boolean;
}

function toCard(state: Pick<StateRow, 'state' | 'stability' | 'difficulty' | 'step' | 'due' | 'last_review_at'>, now: number): Card {
  if (state.state === 'new' || state.stability === null || state.stability === undefined) return newCard(now);
  return {
    state: state.state as Card['state'],
    step: state.step,
    stability: state.stability,
    difficulty: state.difficulty,
    due: ms(state.due),
    lastReview: state.last_review_at ? ms(state.last_review_at) : null,
  };
}

/** Jedna odpowiedź na karcie — zmienia i zwraca ten sam obiekt. */
export function review(state: StateRow, rating: number, desiredRetention = 0.9, now = Date.now()): StateRow {
  const updated = new Scheduler(desiredRetention).reviewCard(toCard(state, now), rating as Rating, now);
  const wasReview = state.state === 'review';
  state.state = updated.state;
  state.stability = updated.stability;
  state.difficulty = updated.difficulty;
  state.due = iso(updated.due);
  state.last_review_at = iso(now);
  state.step = updated.step;
  state.reps = (state.reps || 0) + 1;
  state.correct_reps = state.correct_reps || 0;
  state.lapses = state.lapses || 0;
  if (rating > AGAIN) state.correct_reps += 1;
  else if (wasReview) state.lapses += 1;
  return state;
}

export function previewIntervals(
  state: Pick<StateRow, 'state' | 'stability' | 'difficulty' | 'step' | 'due' | 'last_review_at'> | null,
  desiredRetention = 0.9,
): Record<string, string> {
  const now = Date.now();
  const out: Record<string, string> = {};
  const probe = state ?? { state: 'new', stability: null, difficulty: null, step: null, due: iso(now), last_review_at: null };
  for (const rating of [AGAIN, HARD, GOOD, EASY]) {
    const updated = new Scheduler(desiredRetention).reviewCard(toCard(probe, now), rating as Rating, now);
    out[String(rating)] = humanizeInterval(updated.due - now);
  }
  return out;
}

export function humanizeInterval(deltaMs: number): string {
  const seconds = deltaMs / 1000;
  const minutes = Math.max(1, pyRound(seconds / 60));
  if (minutes < 60) return `${minutes} min`;
  const hours = pyRound(minutes / 60);
  if (hours < 24) return `${hours} godz.`;
  const days = pyRound(seconds / 86400);
  if (days < 31) return days === 1 ? '1 dzień' : `${days} dni`;
  const months = pyRound(days / 30);
  if (months < 12) return months === 1 ? '1 mies.' : `${months} mies.`;
  const years = days / 365;
  return `${years.toFixed(1)} roku`.replace('.', ',');
}

/**
 * Trafienie spośród podanych odpowiedzi to najwyżej „Dobrze”. Szybkie tapnięcie
 * w jedną z czterech bywa zgadnięciem, a „Łatwe” odkładało takie słowo na tak
 * długo, jakby zostało przypomniane z głowy.
 */
export const ratingFromChoice = (isCorrect: boolean): number => (isCorrect ? GOOD : AGAIN);

export function ratingFromOutcome(isCorrect: boolean, elapsedMs: number, partial = false, fastThresholdMs = 4000): number {
  if (!isCorrect) return AGAIN;
  if (partial) return HARD;
  if (elapsedMs > 0 && elapsedMs <= fastThresholdMs) return EASY;
  return GOOD;
}
