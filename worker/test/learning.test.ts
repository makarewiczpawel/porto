import { describe, expect, it } from 'vitest';
import { pickMode } from '../src/services/taskBuilder';
import { AGAIN, EASY, GOOD, ratingFromChoice, ratingFromOutcome } from '../src/services/scheduler';

const ALL = ['flashcard', 'mcq_pt_pl', 'mcq_pl_pt', 'typing', 'cloze', 'matching', 'word_bank', 'listening'];
const mode = (state: string, reps: number, direction: string, stability = 3) => pickMode({ state, reps, stability }, direction, ALL);

describe('forma pytania', () => {
  it('pierwszy powrót nowego słowa ma odpowiedzi do wyboru, następne już nie', () => {
    expect(mode('learning', 1, 'recognition')).toBe('mcq_pt_pl');
    expect(mode('learning', 2, 'recognition')).toBe('flashcard');
    expect(mode('learning', 1, 'production')).toBe('mcq_pl_pt');
    expect(mode('learning', 2, 'production')).toBe('cloze');
  });
  it('zapomniane słowo trzeba przypomnieć, a nie wybrać', () => {
    expect(mode('relearning', 8, 'recognition')).toBe('flashcard');
    expect(mode('relearning', 8, 'production')).toBe('cloze');
  });
  it('utrwalone słowa: ze słuchu i z pamięci', () => {
    expect(mode('review', 8, 'recognition', 40)).toBe('listening');
    expect(mode('review', 8, 'production', 40)).toBe('typing');
  });
});

describe('ocena', () => {
  it('szybkie trafienie z wyboru nie jest „Łatwe”, szybkie wpisanie jest', () => {
    expect(ratingFromChoice(true)).toBe(GOOD);
    expect(ratingFromChoice(false)).toBe(AGAIN);
    expect(ratingFromOutcome(true, 1500)).toBe(EASY);
  });
});
