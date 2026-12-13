import { describe, expect, it } from 'vitest';
import cases from './fixtures/fsrs_cases.json';
import { newCard, Scheduler, pyRound, type Card, type Rating } from '../src/services/fsrs';

describe('FSRS zgodne z py-fsrs 6.3.2', () => {
  it('pyRound zaokrągla połówki do parzystej', () => {
    expect([0.5, 1.5, 2.5, 3.5, 2.4, 2.6].map(pyRound)).toEqual([0, 2, 2, 4, 2, 3]);
  });

  it(`${cases.length} losowych historii daje te same terminy`, () => {
    for (const c of cases as any[]) {
      const sched = new Scheduler(c.retention);
      let i = 0;
      sched.random = () => c.fuzz[i++];
      let card: Card = newCard(c.steps[0].now);
      for (const s of c.steps) {
        card = sched.reviewCard(card, s.rating as Rating, s.now);
        expect(card.state).toBe(s.state);
        expect(card.step).toBe(s.step);
        expect(card.stability).toBeCloseTo(s.stability, 9);
        expect(card.difficulty).toBeCloseTo(s.difficulty, 9);
        expect(Math.abs(card.due - s.due)).toBeLessThanOrEqual(1);
      }
    }
  });
});
