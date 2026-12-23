import { describe, expect, it } from 'vitest';
import { compare } from '../src/services/pronunciation';
import { READINGS, SCENES } from '../src/data/readings';

const states = (expected: string, heard: string) => compare(expected, heard).words.map((w) => w.state).join(' ');

describe('porównanie wymowy', () => {
  it('nie zwraca uwagi na interpunkcję, wielkość liter i akcenty', () => {
    expect(compare('Olá! A água está fria.', 'olá a agua esta fria').score).toBe(100);
  });
  it('łącznik i cyfry nie psują wyniku', () => {
    expect(compare('Tenho três guarda-chuvas.', 'Tenho 3 guarda chuvas').score).toBe(100);
  });
  it('godziny i działania zapisane cyframi też się liczą', () => {
    expect(compare('São duas horas.', 'São 2 horas.').score).toBe(100);
    expect(compare('É uma hora.', 'É 1 hora.').score).toBe(100);
    expect(compare('Quatro mais um são cinco.', '4 + 1 = 5').score).toBe(100);
  });
  it('wskazuje pominięte słowo, a reszta zostaje dobra', () => {
    expect(states('A chave está em cima da mesa', 'a chave está em cima mesa')).toBe('ok ok ok ok ok missing ok');
  });
  it('podobne słowo to „prawie”, inne to brak', () => {
    expect(states('Quero um copo', 'quero um corpo')).toBe('ok ok close');
    expect(states('Quero um copo', 'quero um barco')).toBe('ok ok missing');
  });
  it('dodatkowe słowa nie przesuwają dopasowania', () => {
    expect(states('Gosto de café', 'eh eu gosto muito de café')).toBe('ok ok ok');
  });
  it('cisza to zero', () => {
    expect(compare('Bom dia', '').score).toBe(0);
  });
});

describe('czytanki wbudowane', () => {
  it('mają komplet zdań, pytań i różne identyfikatory', () => {
    expect(new Set(READINGS.map((r) => r.id)).size).toBe(READINGS.length);
    for (const r of READINGS) {
      expect(SCENES).toContain(r.scene);
      expect(r.sentences.length).toBeGreaterThanOrEqual(6);
      expect(r.questions).toHaveLength(3);
      for (const q of r.questions) {
        expect(new Set(q.options).size).toBe(3);
        expect(q.options[q.answer]).toBeTruthy();
      }
    }
  });
});
