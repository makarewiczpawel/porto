import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
// @ts-expect-error — skrypt w czystym JS
import { parseDecks } from '../scripts/build_content.mjs';
import { OPPOSITES_TEXT, oppositesFor } from '../src/data/opposites';
import { shownOpposites, splitOpposites } from '../src/services/taskBuilder';

const SEED = new URL('../../backend/app/seed/', import.meta.url);
const words: { pt: string; pl: string }[] = [
  ...fs
    .readdirSync(SEED)
    .filter((f) => /^decks_.*\.json$/.test(f))
    .flatMap((f) => JSON.parse(fs.readFileSync(new URL(f, SEED), 'utf8')) as any[])
    .flatMap((d) => d.items.filter((i: any) => (i.type ?? 'word') === 'word')),
  ...(parseDecks() as any[]).flatMap((d) => d.words),
];
const rows = OPPOSITES_TEXT.trim().split('\n').map((l) => l.split('|'));
const word = (pt: string, pl: string) => ({ id: pt, pt, pl, type: 'word' });
const caro = word('caro', 'drogi');
const barato = word('barato', 'tani');
const mesa = word('mesa', 'stół');
const casa = word('casa', 'dom');

describe('przeciwieństwa', () => {
  it('każdy wiersz ma cztery pola, a oba słowa z tym znaczeniem są w słowniku', () => {
    const inDictionary = (pt: string, pl: string) => words.some((w) => w.pt === pt && w.pl.includes(pl));
    expect(rows.filter((r) => r.length !== 4 || r.some((f) => !f) || !inDictionary(r[0], r[1]) || !inDictionary(r[2], r[3])).map((r) => r.join('|'))).toEqual([]);
  });
  it('para się nie powtarza', () => {
    const pairs = rows.map((r) => [r[0], r[2]].sort().join('|'));
    expect(new Set(pairs).size).toBe(pairs.length);
  });
  it('działa w obie strony i tylko dla słów o tym znaczeniu', () => {
    expect(oppositesFor(caro)).toEqual([{ pt: 'barato', pl: 'tani' }]);
    expect(oppositesFor(barato)).toEqual([{ pt: 'caro', pl: 'drogi' }]);
    expect(oppositesFor(word('velho', 'stary')).map((o) => o.pt)).toEqual(['novo', 'jovem']);
    expect(oppositesFor(word('caro', 'szanowny'))).toEqual([]);
    expect(oppositesFor({ ...caro, type: 'phrase' })).toEqual([]);
  });
});

describe('przeciwieństwa w sesji', () => {
  it('widać tylko utrwalone i nie pytane w tej samej sesji', () => {
    expect(shownOpposites(caro, new Set(['barato']), new Set(['caro']))).toEqual([{ pt: 'barato', pl: 'tani' }]);
    expect(shownOpposites(caro, new Set(), new Set(['caro']))).toEqual([]);
    expect(shownOpposites(caro, new Set(['barato']), new Set(['caro', 'barato']))).toEqual([]);
  });
  it('dwa nowe przeciwieństwa nie wchodzą razem', () => {
    expect(splitOpposites([caro, barato, mesa, casa], new Set(), 3)).toEqual([caro, mesa, casa]);
  });
  it('nowe słowo czeka, gdy przeciwieństwo jest dopiero w nauce', () => {
    expect(splitOpposites([barato, mesa, casa], new Set(['caro']), 2)).toEqual([mesa, casa]);
  });
  it('gdy brakuje innych słów, sesja i tak jest pełna', () => {
    expect(splitOpposites([caro, barato, mesa], new Set(), 3)).toEqual([caro, mesa, barato]);
  });
});
