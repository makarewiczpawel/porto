import { describe, expect, it } from 'vitest';
import seed1 from '../../backend/app/seed/decks_01_podstawy.json';
import seed2 from '../../backend/app/seed/decks_02_zycie.json';
import seed3 from '../../backend/app/seed/decks_03_jezyk.json';
import seed4 from '../../backend/app/seed/decks_04_codzien.json';
import seed5 from '../../backend/app/seed/decks_05_sytuacje.json';
import seed6 from '../../backend/app/seed/decks_06_sytuacje2.json';
import seed7 from '../../backend/app/seed/decks_07_krotkie.json';
// @ts-expect-error — skrypt w czystym JS
import { parseDecks } from '../scripts/build_content.mjs';
import { LINKS_TEXT, linkKeys, linksFor } from '../src/data/links';

const words = new Set<string>([
  ...[seed1, seed2, seed3, seed4, seed5, seed6, seed7].flatMap((f: any) => f.flatMap((d: any) => d.items.filter((i: any) => (i.type ?? 'word') === 'word').map((i: any) => i.pt))),
  ...(parseDecks() as any[]).flatMap((d) => d.words.map((w: any) => w.pt)),
]);
const rows = LINKS_TEXT.trim().split('\n').map((l) => l.split('|'));

describe('skojarzenia', () => {
  it('każdy wiersz ma pięć pól, znany rodzaj i język', () => {
    expect(rows.filter((r) => r.length !== 5 || !r[0] || !['=', '~', '+', '!'].includes(r[1]) || !['pl', 'en', 'pt'].includes(r[2]) || !r[3]).map((r) => r.join('|'))).toEqual([]);
  });
  it('każde słowo jest w słowniku', () => {
    expect(linkKeys().filter((k) => !words.has(k))).toEqual([]);
  });
  it('słowo ma najwyżej jedno skojarzenie danego rodzaju', () => {
    const keys = rows.map((r) => `${r[0]}|${r[1]}`);
    expect(keys.filter((k, i) => keys.indexOf(k) !== i)).toEqual([]);
  });
  it('słowo-klucz ma obraz, a ostrzeżenie wyjaśnienie; wszystko mieści się na telefonie', () => {
    expect(rows.filter((r) => ['~', '!', '+'].includes(r[1]) && !r[4]).map((r) => r[0])).toEqual([]);
    expect(rows.filter((r) => r[4].length > 75).map((r) => r[0])).toEqual([]);
  });
  it('zwraca skojarzenia tylko słowom', () => {
    expect(linksFor({ pt: 'talher', pl: 'sztuciec', type: 'word' })).toMatchObject([{ kind: 'trap', lang: 'pl', word: 'talerz' }]);
    expect(linksFor({ pt: 'talher', pl: 'sztuciec', type: 'phrase' })).toEqual([]);
    expect(linksFor({ pt: 'xyz', pl: '', type: 'word' })).toEqual([]);
  });
});
