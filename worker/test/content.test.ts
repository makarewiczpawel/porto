import { describe, expect, it } from 'vitest';
import seed1 from '../../backend/app/seed/decks_01_podstawy.json';
import seed2 from '../../backend/app/seed/decks_02_zycie.json';
import seed3 from '../../backend/app/seed/decks_03_jezyk.json';
import seed4 from '../../backend/app/seed/decks_04_codzien.json';
import seed5 from '../../backend/app/seed/decks_05_sytuacje.json';
import seed6 from '../../backend/app/seed/decks_06_sytuacje2.json';
import seed7 from '../../backend/app/seed/decks_07_krotkie.json';
// @ts-expect-error — skrypt w czystym JS
import { parseDecks, parseSentences } from '../scripts/build_content.mjs';
import { clozeParts } from '../src/services/taskBuilder';

const old = new Set([seed1, seed2, seed3, seed4, seed5, seed6, seed7].flatMap((f: any) => f.flatMap((d: any) => d.items.filter((i: any) => (i.type ?? 'word') === 'word').map((i: any) => i.pt))));
const decks = parseDecks() as any[];
const words = decks.flatMap((d) => d.words);
const sentences = parseSentences() as any[];
const example = (pt: string, pl: string) => ({ id: '', item_id: '', pt, pl, cloze_start: null, cloze_end: null, source: '', created_at: '' });

describe('treść: słowa i zdania', () => {
  it('nowe słowa się nie powtarzają i nie dublują starych', () => {
    const list = words.map((w) => w.pt);
    expect(list.filter((w, i) => list.indexOf(w) !== i)).toEqual([]);
    expect(list.filter((w) => old.has(w))).toEqual([]);
  });
  it('w każdym zdaniu da się zrobić lukę na jego słowo', () => {
    const bad = [...words, ...sentences].filter((w) => !clozeParts({ pt: w.pt } as any, example(w.ex, w.exPl)));
    expect(bad.map((w) => `${w.pt}: ${w.ex}`)).toEqual([]);
  });
  it('luka zasłania całe słowo, a nie kawałek innego', () => {
    const cut = (word: string, sentence: string) => clozeParts({ pt: word } as any, example(sentence, ''));
    expect(cut('e', 'Ele tem pão e manteiga.')).toMatchObject({ before: 'Ele tem pão ', answer: 'e' });
    expect(cut('laranja', 'Um quilo de laranjas.')).toMatchObject({ answer: 'laranja', after: 's.' });
    expect(cut('um', 'Algum dia vou.')).toBeNull();
  });
  it('zdania mają długość do powtórzenia ze słuchu i kończą się znakiem', () => {
    const bad = [...words, ...sentences].filter((w) => w.ex.length > 60 || !/[.!?]$/.test(w.ex) || !/[.!?)]$/.test(w.exPl));
    expect(bad.map((w) => w.ex)).toEqual([]);
  });
  it('żadnych brazylijskich słów', () => {
    const banned = /\b(ônibus|trem|celular|geladeira|banheiro|suco|sorvete|xícara|terno|esporte|time|você|tela)\b/i;
    expect([...words, ...sentences].filter((w) => banned.test(w.ex) || banned.test(w.pt)).map((w) => w.ex)).toEqual([]);
  });
  it('zdania do starych słów trafiają w istniejące słowa', () => {
    expect(sentences.filter((s) => !old.has(s.pt)).map((s) => s.pt)).toEqual([]);
  });
});
