/**
 * „Mów na głos” — pytania w stylu metody Callana ze stałych schematów, tylko
 * ze słów, które uczeń już zaczął. Przeniesione z app/services/speaking.py;
 * tabele odmian są identyczne.
 */
import { all } from '../db';
import { type Catalog, type Item, randomChoice, shuffle } from './catalog';
import * as tts from './tts';

interface Verb {
  complement: string;
  tu: string;
  eu: string;
  pl_inf: string;
  pl_inf_neg: string;
  pl_ty: string;
  pl_ja: string;
  pl_ja_neg: string;
  wantable: boolean;
}
const v = (complement: string, tu: string, eu: string, pl_inf: string, pl_inf_neg: string, pl_ty: string, pl_ja: string, pl_ja_neg: string, wantable = true): Verb =>
  ({ complement, tu, eu, pl_inf, pl_inf_neg, pl_ty, pl_ja, pl_ja_neg, wantable });

export const VERBS: Record<string, Verb> = {
  andar: v('a pé', 'andas', 'ando', 'chodzić pieszo', 'chodzić pieszo', 'chodzisz pieszo', 'chodzę pieszo', 'chodzę pieszo'),
  aprender: v('português', 'aprendes', 'aprendo', 'uczyć się portugalskiego', 'uczyć się portugalskiego', 'uczysz się portugalskiego', 'uczę się portugalskiego', 'uczę się portugalskiego'),
  beber: v('café', 'bebes', 'bebo', 'pić kawę', 'pić kawy', 'pijesz kawę', 'piję kawę', 'piję kawy'),
  comer: v('peixe', 'comes', 'como', 'jeść ryby', 'jeść ryb', 'jesz ryby', 'jem ryby', 'jem ryb'),
  comprar: v('roupa', 'compras', 'compro', 'kupować ubrania', 'kupować ubrań', 'kupujesz ubrania', 'kupuję ubrania', 'kupuję ubrań'),
  falar: v('português', 'falas', 'falo', 'mówić po portugalsku', 'mówić po portugalsku', 'mówisz po portugalsku', 'mówię po portugalsku', 'mówię po portugalsku'),
  morar: v('em Lisboa', 'moras', 'moro', 'mieszkać w Lizbonie', 'mieszkać w Lizbonie', 'mieszkasz w Lizbonie', 'mieszkam w Lizbonie', 'mieszkam w Lizbonie'),
  trabalhar: v('ao fim de semana', 'trabalhas', 'trabalho', 'pracować w weekend', 'pracować w weekend', 'pracujesz w weekend', 'pracuję w weekend', 'pracuję w weekend'),
  viajar: v('de comboio', 'viajas', 'viajo', 'podróżować pociągiem', 'podróżować pociągiem', 'podróżujesz pociągiem', 'podróżuję pociągiem', 'podróżuję pociągiem'),
  ver: v('televisão', 'vês', 'vejo', 'oglądać telewizję', 'oglądać telewizji', 'oglądasz telewizję', 'oglądam telewizję', 'oglądam telewizji'),
  precisar: v('de ajuda', 'precisas', 'preciso', 'potrzebować pomocy', 'potrzebować pomocy', 'potrzebujesz pomocy', 'potrzebuję pomocy', 'potrzebuję pomocy', false),
  perceber: v('inglês', 'percebes', 'percebo', 'rozumieć po angielsku', 'rozumieć po angielsku', 'rozumiesz po angielsku', 'rozumiem po angielsku', 'rozumiem po angielsku', false),
};

const POSSESSIONS: Record<string, [string, string]> = {
  carro: ['samochód', 'samochodu'], bicicleta: ['rower', 'roweru'], 'telemóvel': ['komórkę', 'komórki'],
  computador: ['komputer', 'komputera'], chave: ['klucz', 'klucza'], bilhete: ['bilet', 'biletu'],
  passaporte: ['paszport', 'paszportu'], 'cartão': ['kartę', 'karty'], 'guarda-chuva': ['parasol', 'parasola'],
  mala: ['walizkę', 'walizki'], carregador: ['ładowarkę', 'ładowarki'], reserva: ['rezerwację', 'rezerwacji'],
  mapa: ['mapę', 'mapy'], 'irmão': ['brata', 'brata'], 'irmã': ['siostrę', 'siostry'], filho: ['syna', 'syna'],
  filha: ['córkę', 'córki'], namorado: ['chłopaka', 'chłopaka'], namorada: ['dziewczynę', 'dziewczyny'],
};
const MOVABLE: Record<string, string> = {
  chave: 'klucz', copo: 'szklanka', prato: 'talerz', garfo: 'widelec', faca: 'nóż', colher: 'łyżka',
  'chávena': 'filiżanka', carregador: 'ładowarka', 'telemóvel': 'telefon', toalha: 'ręcznik', mala: 'walizka',
  mapa: 'mapa', bilhete: 'bilet', 'cartão': 'karta', saco: 'torba', passaporte: 'paszport',
  'guarda-chuva': 'parasol', comprimido: 'tabletka',
};
const PLACES: Record<string, Record<string, [string, string]>> = {
  mesa: { on: ['em cima da mesa', 'na stole'], under: ['debaixo da mesa', 'pod stołem'], beside: ['ao lado da mesa', 'obok stołu'] },
  cama: { on: ['em cima da cama', 'na łóżku'], under: ['debaixo da cama', 'pod łóżkiem'], beside: ['ao lado da cama', 'obok łóżka'] },
  'sofá': { on: ['em cima do sofá', 'na kanapie'], under: ['debaixo do sofá', 'pod kanapą'], beside: ['ao lado do sofá', 'obok kanapy'] },
  cadeira: { on: ['em cima da cadeira', 'na krześle'], under: ['debaixo da cadeira', 'pod krzesłem'], beside: ['ao lado da cadeira', 'obok krzesła'] },
};
const SKIP_DECKS = new Set(['liczby-i-czas', 'pogoda', 'emocoes']);
const MASS_NOUNS = new Set(['arroz', 'carne', 'cerveja', 'vinho', 'água', 'pão', 'queijo', 'fiambre', 'presunto', 'bacalhau', 'peixe', 'açúcar', 'leite', 'dinheiro', 'trabalho', 'febre',
  'fruta', 'alho', 'couve', 'feijão', 'sal', 'pimenta', 'azeite', 'manteiga', 'farinha', 'frango', 'porco', 'camarão', 'cabelo', 'areia', 'mar', 'céu', 'campo',
  'pele', 'sangue', 'gravidez', 'lixo', 'música', 'futebol', 'experiência', 'pintura', 'passatempo', 'tamanho', 'polícia']);
const NUMBERS: Record<string, number> = { um: 1, dois: 2, 'três': 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10 };
const NUMBER_WORDS: Record<number, string> = Object.fromEntries(Object.entries(NUMBERS).map(([w, n]) => [n, w]));
const POLISH_NUMBERS: Record<number, string> = { 1: 'jeden', 2: 'dwa', 3: 'trzy', 4: 'cztery', 5: 'pięć', 6: 'sześć', 7: 'siedem', 8: 'osiem', 9: 'dziewięć', 10: 'dziesięć' };
const POLISH_HOURS: Record<number, string> = { 1: 'pierwsza', 2: 'druga', 3: 'trzecia', 4: 'czwarta', 5: 'piąta', 6: 'szósta', 7: 'siódma', 8: 'ósma', 9: 'dziewiąta', 10: 'dziesiąta' };
const HOUR_WORDS: Record<number, string> = { ...NUMBER_WORDS, 1: 'uma', 2: 'duas' };

export interface Drill {
  id: string;
  pattern: string;
  cue_label: string;
  cue: string;
  question_pt: string;
  question_pl: string;
  answer_pt: string;
  answer_pl: string;
  item_id: string | null;
  question_audio: string | null;
  answer_audio: string | null;
}

const hexId = () => crypto.randomUUID().replace(/-/g, '');
const make = (pattern: string, cueLabel: string, cue: string, q: string, qPl: string, a: string, aPl: string, item: Item | null): Drill => ({
  id: hexId(), pattern, cue_label: cueLabel, cue, question_pt: q, question_pl: qPl, answer_pt: a, answer_pl: aPl,
  item_id: item ? item.id : null, question_audio: null, answer_audio: null,
});
const indefinite = (gender: string | null) => (gender === 'f' ? 'uma' : 'um');
const capitalize = (text: string) => text.slice(0, 1).toUpperCase() + text.slice(1);
export const firstMeaning = (pl: string) => pl.replace(/;/g, ',').split(',')[0].trim();

type Rand = () => number;

function nounDrill(target: Item, other: Item | null, rand: Rand): Drill {
  const right = `${indefinite(target.gender)} ${target.pt}`;
  const thisPl = firstMeaning(target.pl);
  if (other !== null && rand() < 0.6) {
    const wrong = `${indefinite(other.gender)} ${other.pt}`;
    const otherPl = firstMeaning(other.pl);
    return make('isto', 'To jest', target.pl, `É ${wrong}?`, `Czy to jest ${otherPl}?`, `Não, não é ${wrong}. É ${right}.`,
      `Nie, to nie jest ${otherPl}. To jest ${thisPl}.`, target);
  }
  return make('isto', 'To jest', target.pl, `É ${right}?`, `Czy to jest ${thisPl}?`, `Sim, é ${right}.`, `Tak, to jest ${thisPl}.`, target);
}

function verbDrill(item: Item, rand: Rand): Drill {
  const verb = VERBS[item.pt];
  const phrase = `${item.pt} ${verb.complement}`;
  const yes = rand() < 0.5;
  let q: string, qPl: string, a: string, aPl: string;
  if (rand() < 0.5) {
    [q, qPl] = [`Gostas de ${phrase}?`, `Lubisz ${verb.pl_inf}?`];
    a = yes ? `Sim, gosto de ${phrase}.` : `Não, não gosto de ${phrase}.`;
    aPl = yes ? `Tak, lubię ${verb.pl_inf}.` : `Nie, nie lubię ${verb.pl_inf_neg}.`;
  } else {
    [q, qPl] = [`Queres ${phrase}?`, `Chcesz ${verb.pl_inf}?`];
    a = yes ? `Sim, quero ${phrase}.` : `Não, não quero ${phrase}.`;
    aPl = yes ? `Tak, chcę ${verb.pl_inf}.` : `Nie, nie chcę ${verb.pl_inf_neg}.`;
  }
  return make('verbo', 'Odpowiedz', yes ? 'tak' : 'nie', q, qPl, a, aPl, item);
}

function presentDrill(item: Item, rand: Rand): Drill {
  const verb = VERBS[item.pt];
  const yes = rand() < 0.5;
  return make('presente', 'Odpowiedz', yes ? 'tak' : 'nie', `${capitalize(verb.tu)} ${verb.complement}?`, `${capitalize(verb.pl_ty)}?`,
    yes ? `Sim, ${verb.eu} ${verb.complement}.` : `Não, não ${verb.eu} ${verb.complement}.`,
    yes ? `Tak, ${verb.pl_ja}.` : `Nie, nie ${verb.pl_ja_neg}.`, item);
}

function haveDrill(item: Item, rand: Rand): Drill {
  const [acc, gen] = POSSESSIONS[item.pt];
  const yes = rand() < 0.5;
  const thing = `${indefinite(item.gender)} ${item.pt}`;
  return make('ter', 'Odpowiedz', yes ? 'tak' : 'nie', `Tens ${thing}?`, `Masz ${acc}?`,
    yes ? `Sim, tenho ${thing}.` : `Não, não tenho ${item.pt}.`, yes ? `Tak, mam ${acc}.` : `Nie, nie mam ${gen}.`, item);
}

function whereDrill(item: Item, place: string, rand: Rand): Drill {
  const [wherePt, wherePl] = PLACES[place][randomChoice(['on', 'under', 'beside'], rand)];
  const subject = `${item.article} ${item.pt}`;
  const subjectPl = MOVABLE[item.pt];
  return make('onde', 'Gdzie', wherePl, `Onde está ${subject}?`, `Gdzie jest ${subjectPl}?`,
    `${capitalize(subject)} está ${wherePt}.`, `${capitalize(subjectPl)} jest ${wherePl}.`, item);
}

function timeDrill(known: number[], rand: Rand): Drill | null {
  const hours = known.filter((n) => n >= 1 && n <= 10);
  if (!hours.length) return null;
  const hour = randomChoice(hours, rand);
  return make('horas', 'Która godzina', `${hour}:00`, 'Que horas são?', 'Która jest godzina?',
    hour === 1 ? 'É uma hora.' : `São ${HOUR_WORDS[hour]} horas.`, `Jest ${POLISH_HOURS[hour]}.`, null);
}

function sumDrill(known: number[], rand: Rand): Drill | null {
  const pairs: [number, number][] = [];
  for (const a of known) for (const b of known) if (known.includes(a + b) && a + b <= 10) pairs.push([a, b]);
  if (!pairs.length) return null;
  const [a, b] = randomChoice(pairs, rand);
  const total = a + b;
  return make('contas', 'Policz', `${a} + ${b}`, `Quanto é ${NUMBER_WORDS[a]} mais ${NUMBER_WORDS[b]}?`,
    `Ile to ${POLISH_NUMBERS[a]} plus ${POLISH_NUMBERS[b]}?`,
    `${capitalize(NUMBER_WORDS[a])} mais ${NUMBER_WORDS[b]} ${total === 1 ? 'é' : 'são'} ${NUMBER_WORDS[total]}.`,
    `${capitalize(POLISH_NUMBERS[a])} plus ${POLISH_NUMBERS[b]} to ${POLISH_NUMBERS[total]}.`, null);
}

/** Słowa, które uczeń już zaczął — tylko z nich wolno budować pytania. */
export async function startedWords(db: D1Database, catalog: Catalog, userId: string): Promise<Item[]> {
  const rows = await all<{ item_id: string }>(
    db,
    "SELECT DISTINCT item_id FROM user_item_state WHERE user_id = ? AND direction = 'recognition'",
    userId,
  );
  return rows.map((r) => catalog.get(r.item_id)).filter((i): i is Item => Boolean(i && i.type === 'word' && i.verified));
}

export function buildDrills(catalog: Catalog, words: Item[], count = 12, rand: Rand = Math.random): Drill[] {
  const byPt = new Map(words.map((w) => [w.pt, w]));
  let nouns = words.filter(
    (w) => w.part_of_speech === 'noun' && (w.article === 'o' || w.article === 'a') && (w.gender === 'm' || w.gender === 'f') && !MASS_NOUNS.has(w.pt),
  );
  const verbs = words.filter((w) => w.part_of_speech === 'verb' && w.pt in VERBS);
  const owned = words.filter((w) => w.pt in POSSESSIONS && (w.gender === 'm' || w.gender === 'f'));
  const movable = words.filter((w) => w.pt in MOVABLE && (w.article === 'o' || w.article === 'a'));
  const places = Object.keys(PLACES).filter((p) => byPt.has(p));
  const knownNumbers = [...new Set(words.filter((w) => w.pt in NUMBERS).map((w) => NUMBERS[w.pt]))].sort((a, b) => a - b);

  const deckOf = new Map<string, string>();
  if (nouns.length) {
    const skipped = new Set<string>();
    for (const noun of nouns) {
      for (const link of catalog.linksByItem.get(noun.id) ?? []) {
        if (!deckOf.has(noun.id)) deckOf.set(noun.id, link.deck_id);
        if (SKIP_DECKS.has(catalog.decks.get(link.deck_id)?.slug ?? '')) skipped.add(noun.id);
      }
    }
    nouns = nouns.filter((n) => !skipped.has(n.id));
  }
  const neighbour = (target: Item): Item | null => {
    const same = nouns.filter((n) => n.id !== target.id && deckOf.get(n.id) === deckOf.get(target.id));
    const pool = same.length ? same : nouns.filter((n) => n.id !== target.id);
    return pool.length ? randomChoice(pool, rand) : null;
  };
  for (const pool of [nouns, verbs, owned, movable]) shuffle(pool, rand);

  const perPattern = Math.max(1, Math.floor(count / 4));
  const presentVerbs = verbs.slice(0, perPattern);
  const wantedVerbs = verbs.filter((x) => !presentVerbs.includes(x) && VERBS[x.pt].wantable).slice(0, perPattern);

  const queues: Record<string, Drill[]> = {
    isto: nouns.slice(0, count).map((n) => nounDrill(n, neighbour(n), rand)),
    presente: presentVerbs.map((x) => presentDrill(x, rand)),
    verbo: wantedVerbs.map((x) => verbDrill(x, rand)),
    ter: owned.slice(0, 3).map((x) => haveDrill(x, rand)),
    onde: places.length ? movable.slice(0, 3).map((x) => whereDrill(x, randomChoice(places, rand), rand)) : [],
    horas: [timeDrill(knownNumbers, rand), timeDrill(knownNumbers, rand)].filter((d): d is Drill => d !== null),
    contas: knownNumbers.length >= 3 ? [sumDrill(knownNumbers, rand), sumDrill(knownNumbers, rand)].filter((d): d is Drill => d !== null) : [],
  };
  const order = shuffle(Object.keys(queues).filter((name) => queues[name].length), rand);
  const drills: Drill[] = [];
  while (drills.length < count && order.some((name) => queues[name].length)) {
    for (const name of order) if (queues[name].length && drills.length < count) drills.push(queues[name].shift()!);
  }
  return shuffle(drills, rand);
}

/** Dokleja adresy nagrań, które już są; zwraca teksty bez nagrania. */
export async function attachAudio(db: D1Database, drills: Drill[], voice: string): Promise<string[]> {
  const keys = new Map<string, string>();
  for (const drill of drills) {
    for (const text of [drill.question_pt, drill.answer_pt]) if (!keys.has(text)) keys.set(text, await tts.cacheKey(text, voice, 1.0));
  }
  const have = await tts.existingKeys(db, [...keys.values()]);
  const missing: string[] = [];
  for (const drill of drills) {
    const q = keys.get(drill.question_pt)!;
    const a = keys.get(drill.answer_pt)!;
    drill.question_audio = have.has(q) ? tts.audioUrl(q) : null;
    drill.answer_audio = have.has(a) ? tts.audioUrl(a) : null;
    for (const [text, key] of [[drill.question_pt, q], [drill.answer_pt, a]]) {
      if (!have.has(key) && !missing.includes(text)) missing.push(text);
    }
  }
  return missing;
}
