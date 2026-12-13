/**
 * Ocena wpisanych odpowiedzi — przeniesione 1:1 z app/services/grader.py.
 * Trzy wyniki, nie dwa: brak akcentu albo jedna literówka to nie to samo co
 * złe słowo.
 */
const MIN_LENGTH_FOR_TYPO = 4;
const MAX_TYPO_DISTANCE = 1;

const PUNCTUATION = /[.,;:!?¿¡"'`´“”„«»…()[\]]/g;
const WHITESPACE = /\s+/g;
const COMBINING = /[̀-ͯ]/g;

export type Match = 'exact' | 'accent' | 'typo' | 'wrong';
export interface Grade {
  isCorrect: boolean;
  match: Match;
  correctAnswer: string;
  partial: boolean;
}

/** Pythonowe str.strip() / str.split() tną każdy biały znak Unicode. */
export const pyStrip = (s: string) => s.replace(/^\s+|\s+$/g, '');
export const pySplit = (s: string) => s.split(/\s+/).filter(Boolean);

export function normalize(value: string): string {
  let text = pyStrip(value).toLowerCase();
  text = text.replace(PUNCTUATION, '');
  text = text.replace(WHITESPACE, ' ');
  return pyStrip(text);
}

export function stripAccents(value: string): string {
  return value.normalize('NFD').replace(COMBINING, '');
}

export function levenshtein(a: string, b: string): number {
  const x = Array.from(a);
  const y = Array.from(b);
  if (!x.length) return y.length;
  if (!y.length) return x.length;
  let prev = Array.from({ length: y.length + 1 }, (_, i) => i);
  for (let i = 1; i <= x.length; i++) {
    const cur = [i];
    for (let j = 1; j <= y.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[y.length];
}

export function grade(answer: string, expected: string, alternatives: string[] = [], accentStrict = false): Grade {
  const candidates = [expected, ...alternatives];
  const given = normalize(answer);
  if (!given) return { isCorrect: false, match: 'wrong', correctAnswer: expected, partial: false };

  for (const candidate of candidates) {
    if (given === normalize(candidate)) return { isCorrect: true, match: 'exact', correctAnswer: expected, partial: false };
  }
  const givenBare = stripAccents(given);
  for (const candidate of candidates) {
    if (givenBare === stripAccents(normalize(candidate))) {
      if (accentStrict) return { isCorrect: false, match: 'accent', correctAnswer: expected, partial: false };
      return { isCorrect: true, match: 'accent', correctAnswer: expected, partial: true };
    }
  }
  for (const candidate of candidates) {
    const target = stripAccents(normalize(candidate));
    if (Array.from(target).length < MIN_LENGTH_FOR_TYPO) continue;
    if (levenshtein(givenBare, target) <= MAX_TYPO_DISTANCE) {
      return { isCorrect: true, match: 'typo', correctAnswer: expected, partial: true };
    }
  }
  return { isCorrect: false, match: 'wrong', correctAnswer: expected, partial: false };
}

/** Oczekiwana odpowiedź z różniącymi się znakami w `»…«`, np. `av»ó«`. */
export function diffHint(answer: string, expected: string): string {
  const given = Array.from(normalize(answer));
  const target = Array.from(normalize(expected));
  if (given.join('') === target.join('')) return expected;
  return target.map((ch, i) => ((given[i] ?? '') === ch ? ch : `»${ch}«`)).join('');
}
