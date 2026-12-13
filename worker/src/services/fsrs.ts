/**
 * FSRS-6 — wierne przeniesienie `fsrs.Scheduler` z py-fsrs 6.3.2, którego
 * używał backend w Pythonie.
 *
 * Nie bierzemy ts-fsrs: to ten sam algorytm, ale z innymi drobiazgami
 * (zaokrąglenia, przedział „Trudne” w krokach nauki, rozmycie terminu).
 * Karty przeniesione z Railway muszą dalej liczyć się dokładnie tak samo jak
 * wcześniej, więc kod idzie linia w linię za oryginałem — łącznie z
 * zaokrąglaniem „do parzystej”, jakie ma Pythonowe round().
 */

export const AGAIN = 1;
export const HARD = 2;
export const GOOD = 3;
export const EASY = 4;
export type Rating = 1 | 2 | 3 | 4;

export type FsrsState = 'learning' | 'review' | 'relearning';

export interface Card {
  state: FsrsState;
  step: number | null;
  stability: number | null;
  difficulty: number | null;
  /** ms od epoki */
  due: number;
  lastReview: number | null;
}

const FSRS_DEFAULT_DECAY = 0.1542;
export const DEFAULT_PARAMETERS = [
  0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796, 1.4835, 0.0614, 0.2629,
  1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, FSRS_DEFAULT_DECAY,
];
const STABILITY_MIN = 0.001;
const MIN_DIFFICULTY = 1.0;
const MAX_DIFFICULTY = 10.0;
const FUZZ_RANGES = [
  { start: 2.5, end: 7.0, factor: 0.15 },
  { start: 7.0, end: 20.0, factor: 0.1 },
  { start: 20.0, end: Infinity, factor: 0.05 },
];

const MINUTE = 60_000;
const DAY = 86_400_000;

/** Pythonowe round(): połówki do parzystej. */
export function pyRound(x: number): number {
  const floor = Math.floor(x);
  const diff = x - floor;
  if (diff > 0.5) return floor + 1;
  if (diff < 0.5) return floor;
  return floor % 2 === 0 ? floor : floor + 1;
}

/** `timedelta.days` — dni w dół, także dla ujemnych różnic. */
const wholeDays = (ms: number) => Math.floor(ms / DAY);

export function newCard(now: number): Card {
  return { state: 'learning', step: 0, stability: null, difficulty: null, due: now, lastReview: null };
}

export class Scheduler {
  readonly parameters: number[];
  readonly desiredRetention: number;
  readonly learningSteps = [1 * MINUTE, 10 * MINUTE];
  readonly relearningSteps = [10 * MINUTE];
  readonly maximumInterval = 36500;
  readonly enableFuzzing: boolean;
  private readonly DECAY: number;
  private readonly FACTOR: number;
  /** Losowanie rozmycia — podmienialne w testach. */
  random: () => number = Math.random;

  constructor(desiredRetention = 0.9, opts: { enableFuzzing?: boolean } = {}) {
    this.parameters = DEFAULT_PARAMETERS;
    this.desiredRetention = desiredRetention;
    this.enableFuzzing = opts.enableFuzzing ?? true;
    this.DECAY = -this.parameters[20];
    this.FACTOR = 0.9 ** (1 / this.DECAY) - 1;
  }

  retrievability(card: Card, now: number): number {
    if (card.lastReview === null || card.stability === null) return 0;
    const elapsedDays = Math.max(0, wholeDays(now - card.lastReview));
    return (1 + (this.FACTOR * elapsedDays) / card.stability) ** this.DECAY;
  }

  reviewCard(input: Card, rating: Rating, now: number): Card {
    const card: Card = { ...input };
    const daysSince = card.lastReview !== null ? wholeDays(now - card.lastReview) : null;
    const p = this.parameters;
    let nextInterval: number; // ms

    const toReview = () => {
      card.state = 'review';
      card.step = null;
      return this.nextInterval(card.stability!) * DAY;
    };

    if (card.state === 'learning') {
      const step = card.step as number;
      if (card.stability === null || card.difficulty === null) {
        card.stability = this.initialStability(rating);
        card.difficulty = this.initialDifficulty(rating, true);
      } else if (daysSince !== null && daysSince < 1) {
        card.stability = this.shortTermStability(card.stability, rating);
        card.difficulty = this.nextDifficulty(card.difficulty, rating);
      } else {
        card.stability = this.nextStability(card.difficulty, card.stability, this.retrievability(card, now), rating);
        card.difficulty = this.nextDifficulty(card.difficulty, rating);
      }
      const steps = this.learningSteps;
      if (steps.length === 0 || (step >= steps.length && rating !== AGAIN)) {
        nextInterval = toReview();
      } else if (rating === AGAIN) {
        card.step = 0;
        nextInterval = steps[0];
      } else if (rating === HARD) {
        if (step === 0 && steps.length === 1) nextInterval = steps[0] * 1.5;
        else if (step === 0 && steps.length >= 2) nextInterval = (steps[0] + steps[1]) / 2.0;
        else nextInterval = steps[step];
      } else if (rating === GOOD) {
        if (step + 1 === steps.length) nextInterval = toReview();
        else {
          card.step = step + 1;
          nextInterval = steps[card.step];
        }
      } else {
        nextInterval = toReview();
      }
    } else if (card.state === 'review') {
      if (daysSince !== null && daysSince < 1) {
        card.stability = this.shortTermStability(card.stability!, rating);
      } else {
        card.stability = this.nextStability(card.difficulty!, card.stability!, this.retrievability(card, now), rating);
      }
      card.difficulty = this.nextDifficulty(card.difficulty!, rating);
      if (rating === AGAIN) {
        if (this.relearningSteps.length === 0) {
          nextInterval = this.nextInterval(card.stability) * DAY;
        } else {
          card.state = 'relearning';
          card.step = 0;
          nextInterval = this.relearningSteps[0];
        }
      } else {
        nextInterval = this.nextInterval(card.stability) * DAY;
      }
    } else {
      const step = card.step as number;
      if (daysSince !== null && daysSince < 1) {
        card.stability = this.shortTermStability(card.stability!, rating);
        card.difficulty = this.nextDifficulty(card.difficulty!, rating);
      } else {
        card.stability = this.nextStability(card.difficulty!, card.stability!, this.retrievability(card, now), rating);
        card.difficulty = this.nextDifficulty(card.difficulty!, rating);
      }
      const steps = this.relearningSteps;
      if (steps.length === 0 || (step >= steps.length && rating !== AGAIN)) {
        nextInterval = toReview();
      } else if (rating === AGAIN) {
        card.step = 0;
        nextInterval = steps[0];
      } else if (rating === HARD) {
        if (step === 0 && steps.length === 1) nextInterval = steps[0] * 1.5;
        else if (step === 0 && steps.length >= 2) nextInterval = (steps[0] + steps[1]) / 2.0;
        else nextInterval = steps[step];
      } else if (rating === GOOD) {
        if (step + 1 === steps.length) nextInterval = toReview();
        else {
          card.step = step + 1;
          nextInterval = steps[card.step];
        }
      } else {
        nextInterval = toReview();
      }
    }
    void p;

    if (this.enableFuzzing && card.state === 'review') nextInterval = this.fuzzedInterval(nextInterval);
    card.due = now + nextInterval;
    card.lastReview = now;
    return card;
  }

  private clampDifficulty(d: number) {
    return Math.min(Math.max(d, MIN_DIFFICULTY), MAX_DIFFICULTY);
  }
  private clampStability(s: number) {
    return Math.max(s, STABILITY_MIN);
  }
  private initialStability(rating: Rating) {
    return this.clampStability(this.parameters[rating - 1]);
  }
  private initialDifficulty(rating: Rating, clamp: boolean) {
    const d = this.parameters[4] - Math.E ** (this.parameters[5] * (rating - 1)) + 1;
    return clamp ? this.clampDifficulty(d) : d;
  }
  nextInterval(stability: number): number {
    let next = (stability / this.FACTOR) * (this.desiredRetention ** (1 / this.DECAY) - 1);
    next = pyRound(next);
    next = Math.max(next, 1);
    return Math.min(next, this.maximumInterval);
  }
  private shortTermStability(stability: number, rating: Rating) {
    const p = this.parameters;
    let inc = Math.E ** (p[17] * (rating - 3 + p[18])) * stability ** -p[19];
    if (rating !== AGAIN) inc = Math.max(inc, 1.0);
    return this.clampStability(stability * inc);
  }
  private nextDifficulty(difficulty: number, rating: Rating) {
    const p = this.parameters;
    const arg1 = this.initialDifficulty(EASY, false);
    const delta = -(p[6] * (rating - 3));
    const arg2 = difficulty + ((10.0 - difficulty) * delta) / 9.0;
    return this.clampDifficulty(p[7] * arg1 + (1 - p[7]) * arg2);
  }
  private nextStability(difficulty: number, stability: number, r: number, rating: Rating) {
    const p = this.parameters;
    let next: number;
    if (rating === AGAIN) {
      const longTerm = p[11] * difficulty ** -p[12] * ((stability + 1) ** p[13] - 1) * Math.E ** ((1 - r) * p[14]);
      const shortTerm = stability / Math.E ** (p[17] * p[18]);
      next = Math.min(longTerm, shortTerm);
    } else {
      const hardPenalty = rating === HARD ? p[15] : 1;
      const easyBonus = rating === EASY ? p[16] : 1;
      next =
        stability *
        (1 + Math.E ** p[8] * (11 - difficulty) * stability ** -p[9] * (Math.E ** ((1 - r) * p[10]) - 1) * hardPenalty * easyBonus);
    }
    return this.clampStability(next);
  }
  private fuzzedInterval(intervalMs: number): number {
    const intervalDays = wholeDays(intervalMs);
    if (intervalDays < 2.5) return intervalMs;
    let delta = 1.0;
    for (const range of FUZZ_RANGES) {
      delta += range.factor * Math.max(Math.min(intervalDays, range.end) - range.start, 0.0);
    }
    let minIvl = pyRound(intervalDays - delta);
    let maxIvl = pyRound(intervalDays + delta);
    minIvl = Math.max(2, minIvl);
    maxIvl = Math.min(maxIvl, this.maximumInterval);
    minIvl = Math.min(minIvl, maxIvl);
    const fuzzed = this.random() * (maxIvl - minIvl + 1) + minIvl;
    return Math.min(pyRound(fuzzed), this.maximumInterval) * DAY;
  }
}
