import { describe, expect, it } from 'vitest';
import { gameXp, readingXp } from '../src/services/motivation';

describe('punkty za gry i czytanie', () => {
  it('runda bez pomyłki daje 2 za odpowiedź, najwyżej 40', () => {
    expect(gameXp(8, 0)).toBe(16);
    expect(gameXp(200, 0)).toBe(40);
  });
  it('zgadywanie daje połowę, a pusta runda nic', () => {
    expect(gameXp(30, 30)).toBe(20);
    expect(gameXp(0, 12)).toBe(0);
    expect(gameXp(1, 60)).toBe(1);
  });
  it('czytanka: 20 za tekst i 5 za odpowiedź', () => {
    expect(readingXp(0)).toBe(20);
    expect(readingXp(3)).toBe(35);
  });
});
