/**
 * Budowanie sesji nauki: które karty, w jakiej kolejności i w jakiej formie.
 * Przeniesione z app/services/task_builder.py; różnica jest jedna — wybór
 * dystraktorów, klocków i rozkładu po taliach dzieje się w pamięci, na
 * słowniku wczytanym raz (patrz catalog.ts), a nie zapytaniem na pytanie.
 */
import type { CurrentUser } from '../env';
import { linksFor } from '../data/links';
import { oppositesFor, type Opposite } from '../data/opposites';
import { all, iso, json } from '../db';
import { type Catalog, type Example, type Item, displayPt, isWord, randomChoice, shuffle } from './catalog';
import { normalize, pySplit, stripAccents } from './grader';
import { type StateRow, previewIntervals } from './scheduler';
import * as catchUp from './catchUp';
import * as stats from './stats';
import { audioIndex } from './voiceLibrary';

export const NEW_EVERY = 4;
export const FRAGILE_STABILITY_DAYS = 21;
export const MCQ_CHOICES = 4;
export const MATCHING_PAIRS = 5;
export const WORD_BANK_EXTRA = 3;
export const SPEAKABLE_TYPES = ['phrase', 'sentence'];
export const PRODUCTION_UNLOCK_AT = 2;
export const MIN_DECK_WORDS = 5;
/** Przy ilu powtórkach słowo w nauce dostaje jeszcze odpowiedzi do wyboru. */
export const SUPPORTED_REPS = 2;

export interface Task {
  index: number;
  item_id: string;
  direction: string;
  mode: string;
  is_new: boolean;
  [key: string]: unknown;
}

type Rand = () => number;

// ── wybór formy pytania ──────────────────────────────────────────────────
/**
 * Test wyboru pomaga tylko przy pierwszym powrocie słowa. Potem trzeba je
 * przypomnieć samemu: z czterech odpowiedzi da się zgadnąć, a przypominanie
 * uczy zwykle mocniej niż rozpoznawanie (Rowland 2014: g = 0,61 wobec 0,29;
 * Adesope 2017 widzi to odwrotnie, więc pierwszy powrót zostaje z wyborem).
 */
const needsSupport = (state: Pick<StateRow, 'state' | 'reps'>) => state.state === 'learning' && state.reps < SUPPORTED_REPS;

export function pickMode(state: Pick<StateRow, 'state' | 'stability' | 'reps'> | null, direction: string, enabled: string[]): string {
  const first = (...candidates: string[]) => {
    for (const mode of candidates) if (enabled.includes(mode)) return mode;
    return enabled.length ? enabled[0] : 'flashcard';
  };
  const mcq = direction === 'recognition' ? 'mcq_pt_pl' : 'mcq_pl_pt';
  if (state === null || state.state === 'new') return first('flashcard', mcq);
  if (needsSupport(state)) return first(mcq, 'flashcard');
  const fragile = (state.stability || 0) < FRAGILE_STABILITY_DAYS;
  if (direction === 'recognition') {
    return !fragile ? first('listening', 'flashcard', mcq) : first('flashcard', mcq, 'listening');
  }
  return !fragile ? first('typing', 'cloze', mcq) : first('cloze', mcq, 'typing');
}

export function chooseMode(
  state: Pick<StateRow, 'state' | 'stability' | 'reps'> | null,
  direction: string,
  enabled: string[],
  item: Item,
  hasAudio: boolean,
  aiConfigured: boolean,
): string {
  const remaining = enabled.filter((m) => m !== 'matching');
  if (
    direction === 'production' &&
    remaining.includes('translate_ai') &&
    state !== null &&
    state.state === 'review' &&
    supports('translate_ai', item, false, aiConfigured)
  ) {
    return 'translate_ai';
  }
  if (
    direction === 'production' &&
    SPEAKABLE_TYPES.includes(item.type) &&
    remaining.includes('word_bank') &&
    state !== null &&
    state.state === 'review' &&
    supports('word_bank', item, false, aiConfigured)
  ) {
    return 'word_bank';
  }
  while (remaining.length) {
    const mode = pickMode(state, direction, remaining);
    if (supports(mode, item, hasAudio, aiConfigured)) return mode;
    remaining.splice(remaining.indexOf(mode), 1);
  }
  return 'flashcard';
}

/** Błędne odpowiedzi, które naprawdę pasują do pytania. */
function distractors(catalog: Catalog, item: Item, count: number, deckIds: string[] | null, rand: Rand): Item[] {
  const base = [...catalog.items.values()].filter((c) => c.id !== item.id && c.verified && isWord(c));
  const tiers: Item[][] = [];
  if (deckIds && deckIds.length) {
    const inDecks = new Set(
      catalog.links.filter((l) => deckIds.includes(l.deck_id)).map((l) => l.item_id),
    );
    tiers.push(
      base.filter((c) => inDecks.has(c.id) && c.part_of_speech === item.part_of_speech && c.cefr_level === item.cefr_level),
    );
  }
  tiers.push(base.filter((c) => c.part_of_speech === item.part_of_speech && c.cefr_level === item.cefr_level));
  tiers.push(base.filter((c) => c.part_of_speech === item.part_of_speech));
  tiers.push(base.filter((c) => c.cefr_level === item.cefr_level));
  tiers.push(base);

  const chosen: Item[] = [];
  const seen = new Set([item.id]);
  const seenText = new Set([item.pl.trim().toLowerCase(), item.pt.trim().toLowerCase()]);
  for (const tier of tiers) {
    if (chosen.length >= count) break;
    for (const candidate of shuffle([...tier], rand).slice(0, count * 4)) {
      if (chosen.length >= count) break;
      if (seen.has(candidate.id)) continue;
      if (seenText.has(candidate.pl.trim().toLowerCase()) || seenText.has(candidate.pt.trim().toLowerCase())) continue;
      chosen.push(candidate);
      seen.add(candidate.id);
      seenText.add(candidate.pl.trim().toLowerCase());
      seenText.add(candidate.pt.trim().toLowerCase());
    }
  }
  return chosen;
}

/** Spłaszczona kopia (małe litery, bez akcentów) z mapą na pozycje oryginału. */
function flatten(text: string): [string, number[]] {
  const flat: string[] = [];
  const indexMap: number[] = [];
  const chars = Array.from(text);
  let offset = 0;
  for (const char of chars) {
    for (const piece of Array.from(stripAccents(char).toLowerCase())) {
      flat.push(piece);
      indexMap.push(offset);
    }
    offset += char.length;
  }
  return [flat.join(''), indexMap];
}

const isLetter = (char: string | undefined) => char !== undefined && /[\p{L}\p{M}\p{N}]/u.test(char);

/**
 * Gdzie w zdaniu stoi to słowo — najpierw jako cały wyraz. Bez tego luka na „e”
 * albo „um” wypadała w środku innego wyrazu. Dłuższe słowo może być też początkiem
 * wyrazu („laranja” w „laranjas”), krótkie nie.
 */
function findWord(sentence: string, word: string): number {
  let loose = -1;
  for (let at = sentence.indexOf(word); at >= 0; at = sentence.indexOf(word, at + 1)) {
    if (isLetter(sentence[at - 1])) continue;
    if (!isLetter(sentence[at + word.length])) return at;
    if (loose < 0 && word.length >= 4) loose = at;
  }
  return loose;
}

export function clozeParts(item: Item, example: Example): { before: string; answer: string; after: string } | null {
  const pt = example.pt;
  if (example.cloze_start !== null && example.cloze_end !== null && example.cloze_start !== undefined && example.cloze_end !== undefined) {
    const start = example.cloze_start;
    const end = example.cloze_end;
    if (start >= 0 && start < end && end <= pt.length) {
      return { before: pt.slice(0, start), answer: pt.slice(start, end), after: pt.slice(end) };
    }
  }
  const [flatSentence, indexMap] = flatten(pt);
  const candidates = [item.pt];
  if (item.pt.includes(' ')) candidates.push(pySplit(item.pt).at(-1)!);
  for (const needle of candidates) {
    const [flatNeedle] = flatten(needle);
    if (!flatNeedle) continue;
    const position = findWord(flatSentence, flatNeedle);
    if (position < 0) continue;
    const start = indexMap[position];
    const lastIndex = indexMap[position + flatNeedle.length - 1];
    const end = lastIndex + (pt.codePointAt(lastIndex)! > 0xffff ? 2 : 1);
    return { before: pt.slice(0, start), answer: pt.slice(start, end), after: pt.slice(end) };
  }
  return null;
}

const firstExample = (item: Item) => item.examples[0] ?? null;

export function translationPair(item: Item): [string, string] | null {
  if (SPEAKABLE_TYPES.includes(item.type)) return [item.pl, item.pt];
  const example = firstExample(item);
  return example ? [example.pl, example.pt] : null;
}

export function supports(mode: string, item: Item, hasAudio = false, aiConfigured = false): boolean {
  if (mode === 'cloze') {
    const example = firstExample(item);
    return example !== null && clozeParts(item, example) !== null;
  }
  if (mode === 'word_bank') {
    const text = SPEAKABLE_TYPES.includes(item.type) ? item.pt : (firstExample(item)?.pt ?? '');
    return pySplit(text).length >= 3;
  }
  if (mode === 'listening') return hasAudio;
  if (mode === 'translate_ai') return translationPair(item) !== null && aiConfigured;
  return true;
}

function wordBank(catalog: Catalog, item: Item, rand: Rand) {
  let sentence: string;
  let translation: string;
  if (SPEAKABLE_TYPES.includes(item.type)) [sentence, translation] = [item.pt, item.pl];
  else {
    const example = firstExample(item);
    [sentence, translation] = example ? [example.pt, example.pl] : [item.pt, item.pl];
  }
  const tokens = pySplit(sentence);
  const others: string[] = [];
  for (const other of catalog.items.values()) {
    if (other.id === item.id) continue;
    for (const ex of other.examples) others.push(ex.pt);
  }
  const pool = shuffle(others, rand).slice(0, 12);
  const used = new Set(tokens.map((t) => stripAccents(normalize(t))));
  const extra: string[] = [];
  for (const other of pool) {
    for (const word of pySplit(other)) {
      const key = stripAccents(normalize(word));
      if (key && !used.has(key) && extra.length < WORD_BANK_EXTRA) {
        used.add(key);
        extra.push(word);
      }
    }
  }
  return { question: translation, tokens, extra, sentence };
}

export function buildTask(
  catalog: Catalog,
  index: number,
  item: Item,
  direction: string,
  mode: string,
  isNew: boolean,
  deckIds: string[] | null,
  state: StateRow | null,
  desiredRetention: number,
  audio: Record<string, string> = {},
  rand: Rand = Math.random,
): Task {
  const example = firstExample(item);
  const payload: Record<string, unknown> = {
    pt: displayPt(item),
    pl: item.pl,
    type: item.type,
    cefr_level: item.cefr_level,
    part_of_speech: item.part_of_speech,
    notes: item.notes,
    links: linksFor(item),
    example: example ? { pt: example.pt, pl: example.pl } : null,
    reply: item.reply_pt ? { pt: item.reply_pt, pl: item.reply_pl } : null,
    audio: audio ?? {},
  };

  if (mode === 'mcq_pt_pl' || mode === 'mcq_pl_pt') {
    const wrong = distractors(catalog, item, MCQ_CHOICES - 1, deckIds, rand);
    const label = (c: Item) => (mode === 'mcq_pt_pl' ? c.pl : displayPt(c));
    const options = shuffle([label(item), ...wrong.map(label)], rand);
    payload.question = mode === 'mcq_pt_pl' ? displayPt(item) : item.pl;
    payload.options = options;
    payload.answer_index = options.indexOf(label(item));
  } else if (mode === 'listening') {
    const wrong = distractors(catalog, item, MCQ_CHOICES - 1, deckIds, rand);
    const options = shuffle([item.pl, ...wrong.map((w) => w.pl)], rand);
    payload.question = null;
    payload.options = options;
    payload.answer_index = options.indexOf(item.pl);
  } else if (mode === 'flashcard') {
    payload.front = direction === 'recognition' ? displayPt(item) : item.pl;
    payload.back = direction === 'recognition' ? item.pl : displayPt(item);
    payload.intervals = previewIntervals(state, desiredRetention);
  } else if (mode === 'typing') {
    payload.question = item.pl;
    payload.expected = displayPt(item);
    payload.alternatives = [...(item.pt_alt ?? [])];
  } else if (mode === 'cloze') {
    const parts = example ? clozeParts(item, example) : null;
    if (parts === null) {
      payload.question = item.pl;
      payload.expected = displayPt(item);
      mode = 'typing';
    } else {
      payload.cloze = parts;
      payload.expected = parts.answer;
      payload.alternatives = [];
      payload.question = example!.pl;
    }
  } else if (mode === 'translate_ai') {
    const pair = translationPair(item);
    if (pair === null) {
      payload.question = item.pl;
      payload.expected = displayPt(item);
      mode = 'typing';
    } else {
      [payload.question, payload.expected] = pair;
      payload.alternatives = [];
    }
  } else if (mode === 'word_bank') {
    const bank = wordBank(catalog, item, rand);
    payload.question = bank.question;
    payload.tokens = bank.tokens;
    payload.extra = bank.extra;
    payload.expected = bank.sentence;
  }
  return { index, item_id: item.id, direction, mode, is_new: isNew, ...payload };
}

function buildMatchingTask(catalog: Catalog, index: number, states: StateRow[]): Task | null {
  const pairs: Record<string, unknown>[] = [];
  for (const state of states) {
    const item = catalog.get(state.item_id);
    if (!item) continue;
    pairs.push({ item_id: item.id, pt: displayPt(item), pl: item.pl });
  }
  if (pairs.length < 2) return null;
  return {
    index,
    item_id: pairs[0].item_id as string,
    direction: 'recognition',
    mode: 'matching',
    is_new: false,
    pairs,
    pt: pairs[0].pt,
    pl: pairs[0].pl,
  };
}

// ── co wchodzi do sesji ──────────────────────────────────────────────────
export function resolveDecks(catalog: Catalog, user: CurrentUser, deckIds: string[] | null | undefined): string[] | null {
  if (!deckIds || !deckIds.length) return null;
  const wanted = new Set(deckIds);
  // Kolejność jak w bazie (Postgres zwracał wiersze bez ORDER BY) — tu po
  // kolejności talii, co daje stabilny wynik.
  return [...catalog.decks.values()].filter((d) => wanted.has(d.id) && (d.is_shared || d.owner_id === user.id)).map((d) => d.id);
}

async function userStates(db: D1Database, userId: string): Promise<StateRow[]> {
  return all<StateRow>(db, 'SELECT * FROM user_item_state WHERE user_id = ?', userId);
}

function dueStates(catalog: Catalog, states: StateRow[], now: string, limit: number, deckIds: string[] | null): StateRow[] {
  const inDecks = deckIds ? new Set(catalog.links.filter((l) => deckIds.includes(l.deck_id)).map((l) => l.item_id)) : null;
  return states
    .filter((s) => {
      if (s.suspended) return false;
      if (s.due > now) return false;
      const item = catalog.get(s.item_id);
      if (!item || !item.verified || !isWord(item)) return false;
      return inDecks === null || inDecks.has(s.item_id);
    })
    .sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0))
    .slice(0, limit);
}

type Word = Pick<Item, 'id' | 'pt' | 'pl' | 'type'>;

/** Przeciwieństwa do pokazania po odpowiedzi: już utrwalone i niepytane w tej sesji
 *  (inaczej byłyby podpowiedzią do karty, która dopiero przyjdzie). */
export function shownOpposites(item: Word, known: Set<string>, inSession: Set<string>): Opposite[] {
  return oppositesFor(item).filter((o) => known.has(o.pt) && !inSession.has(o.pt));
}

/** Nowe słowa bez par przeciwieństw: drugie z pary czeka, aż pierwsze się utrwali.
 *  Odłożone wchodzą tylko wtedy, gdy innych nowych słów zabrakło. */
export function splitOpposites<T extends Word>(items: T[], learning: Set<string>, limit: number): T[] {
  const taken = new Set(learning);
  const out: T[] = [];
  const waiting: T[] = [];
  for (const item of items) {
    if (out.length >= limit) break;
    if (oppositesFor(item).some((o) => taken.has(o.pt))) waiting.push(item);
    else {
      taken.add(item.pt);
      out.push(item);
    }
  }
  return [...out, ...waiting].slice(0, limit);
}

function newItems(catalog: Catalog, user: CurrentUser, seen: Set<string>, learning: Set<string>, limit: number, deckIds: string[] | null): Item[] {
  if (limit <= 0) return [];
  const rows: { item: Item; deckPos: number; pos: number }[] = [];
  for (const link of catalog.links) {
    const deck = catalog.decks.get(link.deck_id);
    const item = catalog.get(link.item_id);
    if (!deck || !item) continue;
    if (!item.verified || !isWord(item) || seen.has(item.id)) continue;
    if (!(deck.is_shared || deck.owner_id === user.id)) continue;
    if (deckIds && !deckIds.includes(link.deck_id)) continue;
    rows.push({ item, deckPos: deck.position, pos: link.position });
  }
  rows.sort((a, b) => a.deckPos - b.deckPos || a.pos - b.pos);
  const out: Item[] = [];
  const ids = new Set<string>();
  for (const { item } of rows.slice(0, limit * 3)) {
    if (ids.has(item.id)) continue;
    ids.add(item.id);
    out.push(item);
  }
  return splitOpposites(out, learning, limit);
}

const SPREAD_WINDOW = 3;
const SAME_ITEM_COST = 100;
const NEAR_IN_DECK = 2;
const NEAR_COST = 5;
type Spot = [string, string | null, number | null];

function clash(recent: Spot[], candidate: Spot): number {
  let cost = 0;
  const window = recent.slice(-SPREAD_WINDOW);
  [...window].reverse().forEach((previous, i) => {
    const back = i + 1;
    const weight = SPREAD_WINDOW + 1 - back;
    const [item, deck, spot] = candidate;
    const [wasItem, wasDeck, wasSpot] = previous;
    if (wasItem === item) cost += weight * SAME_ITEM_COST;
    else if (wasDeck !== null && wasDeck === deck) {
      const near = spot !== null && wasSpot !== null && Math.abs(spot - wasSpot) <= NEAR_IN_DECK;
      cost += weight * (near ? NEAR_COST : 1);
    }
  });
  return cost;
}

export function spread<T>(entries: T[], key: (e: T) => Spot, rand: Rand): T[] {
  const pool = shuffle([...entries], rand);
  const out: T[] = [];
  const recent: Spot[] = [];
  while (pool.length) {
    let best = 0;
    let bestCost: number | null = null;
    for (let index = 0; index < pool.length; index++) {
      const cost = clash(recent, key(pool[index]));
      if (bestCost === null || cost < bestCost) {
        best = index;
        bestCost = cost;
      }
      if (cost === 0) break;
    }
    const [chosen] = pool.splice(best, 1);
    out.push(chosen);
    recent.push(key(chosen));
  }
  return out;
}

/** Gdzie pozycja leży: pierwsza talia (po pozycji talii) i miejsce w niej. */
function placement(catalog: Catalog, itemIds: string[]): Map<string, [string, number]> {
  const found = new Map<string, [string, number]>();
  for (const itemId of itemIds) {
    if (found.has(itemId)) continue;
    const links = (catalog.linksByItem.get(itemId) ?? [])
      .filter((l) => catalog.decks.has(l.deck_id))
      .sort((a, b) => catalog.decks.get(a.deck_id)!.position - catalog.decks.get(b.deck_id)!.position || (a.deck_id < b.deck_id ? -1 : 1));
    if (links.length) found.set(itemId, [links[0].deck_id, links[0].position]);
  }
  return found;
}

export function interleave<R, N>(reviews: R[], news: N[]): [boolean, R | N][] {
  const out: [boolean, R | N][] = [];
  const left = [...news];
  reviews.forEach((entry, i) => {
    out.push([false, entry]);
    if (left.length && (i + 1) % NEW_EVERY === 0) out.push([true, left.shift()!]);
  });
  for (const n of left) out.push([true, n]);
  return out;
}

/** Karta produkcji dla każdego słowa rozpoznawanego pewnie — jednym poleceniem. */
async function unlockProduction(db: D1Database, userId: string, now: string): Promise<number> {
  const res = await db
    .prepare(
      `INSERT INTO user_item_state (user_id, item_id, direction, state, due, reps, correct_reps, lapses, suspended)
       SELECT s.user_id, s.item_id, 'production', 'new', ?, 0, 0, 0, 0
         FROM user_item_state s JOIN items i ON i.id = s.item_id
        WHERE s.user_id = ? AND s.direction = 'recognition' AND s.correct_reps >= ? AND s.suspended = 0
          AND i.type = 'word'
          AND NOT EXISTS (SELECT 1 FROM user_item_state p
                           WHERE p.user_id = s.user_id AND p.item_id = s.item_id AND p.direction = 'production')`,
    )
    .bind(now, userId, PRODUCTION_UNLOCK_AT)
    .run();
  return res.meta.changes ?? 0;
}

export interface QueueCounts {
  due: number;
  new_available: number;
  next_due_at: string | null;
  catch_up: catchUp.Plan | null;
}

/** Ile czeka w kolejce — liczone w pamięci na stanach i słowniku. */
export async function queueCounts(
  db: D1Database,
  catalog: Catalog,
  user: CurrentUser,
  states: StateRow[],
  now: number,
  deckIds: string[] | null = null,
  recordCatchUp = false,
): Promise<QueueCounts> {
  const nowIso = iso(now);
  let due = 0;
  let nextDue: string | null = null;
  const seen = new Set<string>();
  for (const s of states) {
    seen.add(s.item_id);
    if (s.suspended) continue;
    const item = catalog.get(s.item_id);
    if (!item || !isWord(item)) continue;
    if (s.due <= nowIso) {
      if (item.verified) due += 1;
    } else if (nextDue === null || s.due < nextDue) nextDue = s.due;
  }
  const fresh = new Set<string>();
  for (const link of catalog.links) {
    const item = catalog.get(link.item_id);
    const deck = catalog.decks.get(link.deck_id);
    if (!item || !deck || !item.verified || !isWord(item) || seen.has(item.id)) continue;
    if (!(deck.is_shared || deck.owner_id === user.id)) continue;
    fresh.add(item.id);
  }
  void deckIds;
  return {
    due,
    new_available: fresh.size,
    next_due_at: nextDue,
    catch_up: await catchUp.refresh(db, user, due, stats.localDay(user, now), recordCatchUp),
  };
}

/** To samo co queueCounts, ale jednym zapytaniem SQL — dla ekranu „Dziś”,
 *  który nie potrzebuje całego słownika w pamięci. */
export async function queueCountsSql(db: D1Database, user: CurrentUser, now: number, recordCatchUp = false): Promise<QueueCounts> {
  const nowIso = iso(now);
  const row = await db
    .prepare(
      `SELECT
         (SELECT count(*) FROM user_item_state s JOIN items i ON i.id = s.item_id
           WHERE s.user_id = ?1 AND s.suspended = 0 AND s.due <= ?2 AND i.verified = 1 AND i.type = 'word') AS due,
         (SELECT count(DISTINCT i.id) FROM items i JOIN deck_items di ON di.item_id = i.id JOIN decks d ON d.id = di.deck_id
           WHERE i.verified = 1 AND i.type = 'word' AND (d.is_shared = 1 OR d.owner_id = ?1)
             AND i.id NOT IN (SELECT item_id FROM user_item_state WHERE user_id = ?1)) AS new_available,
         (SELECT min(s.due) FROM user_item_state s JOIN items i ON i.id = s.item_id
           WHERE s.user_id = ?1 AND s.suspended = 0 AND s.due > ?2 AND i.type = 'word') AS next_due_at`,
    )
    .bind(user.id, nowIso)
    .first<{ due: number; new_available: number; next_due_at: string | null }>();
  const due = Number(row?.due ?? 0);
  return {
    due,
    new_available: Number(row?.new_available ?? 0),
    next_due_at: row?.next_due_at ?? null,
    catch_up: await catchUp.refresh(db, user, due, stats.localDay(user, now), recordCatchUp),
  };
}

export async function buildSession(
  db: D1Database,
  catalog: Catalog,
  user: CurrentUser,
  opts: { deckIds?: string[] | null; newLimit?: number | null; reviewLimit?: number | null; modes?: string[] | null; now?: number; aiConfigured: boolean; rand?: Rand },
): Promise<{ tasks: Task[]; resolvedDecks: string[] | null }> {
  const now = opts.now ?? Date.now();
  const rand = opts.rand ?? Math.random;
  const settings = user.settings;
  const resolvedDecks = resolveDecks(catalog, user, opts.deckIds);
  let enabled = opts.modes && opts.modes.length ? [...opts.modes] : [...json<string[]>(settings.enabled_modes, [])];
  if (!enabled.length) enabled = ['flashcard'];

  let reviewCap = opts.reviewLimit ?? settings.review_limit;
  const newCap = opts.newLimit ?? settings.new_per_day;

  let states = await userStates(db, user.id);
  if (opts.reviewLimit === null || opts.reviewLimit === undefined) {
    const plan = (await queueCounts(db, catalog, user, states, now, resolvedDecks)).catch_up;
    if (plan !== null && !plan.finished) reviewCap = plan.today;
  }

  if (await unlockProduction(db, user.id, iso(now))) states = await userStates(db, user.id);

  let due = dueStates(catalog, states, iso(now), reviewCap, resolvedDecks);
  // Słowo jest utrwalone, gdy jego rozpoznawanie przeszło z nauki do powtórek.
  const known = new Set<string>();
  const learning = new Set<string>();
  for (const s of states) {
    const item = s.direction === 'recognition' ? catalog.get(s.item_id) : undefined;
    if (item) (s.state === 'review' ? known : learning).add(item.pt);
  }
  let fresh = newItems(catalog, user, new Set(states.map((s) => s.item_id)), learning, newCap, resolvedDecks);

  const spots = placement(catalog, [...due.map((s) => s.item_id), ...fresh.map((i) => i.id)]);
  const where = (itemId: string): Spot => {
    const found = spots.get(itemId);
    return [itemId, found ? found[0] : null, found ? found[1] : null];
  };
  due = spread(due, (s) => where(s.item_id), rand);
  fresh = spread(fresh, (i) => where(i.id), rand);

  const tasks: Task[] = [];
  let warmup: StateRow[] = [];
  if (enabled.includes('matching')) {
    const recognitionDue = due.filter((s) => s.direction === 'recognition' && s.state === 'review');
    if (recognitionDue.length >= MATCHING_PAIRS) {
      warmup = recognitionDue.slice(0, MATCHING_PAIRS);
      const warmIds = new Set(warmup.map((s) => `${s.item_id}|${s.direction}`));
      due = due.filter((s) => !warmIds.has(`${s.item_id}|${s.direction}`));
      const task = buildMatchingTask(catalog, 0, warmup);
      if (task) tasks.push(task);
      else due = [...warmup, ...due];
    }
  }

  const queue: [boolean, Item, StateRow | null, string][] = [];
  for (const [isNew, entry] of interleave<StateRow, Item>(due, fresh)) {
    if (isNew) queue.push([true, entry as Item, null, 'recognition']);
    else {
      const state = entry as StateRow;
      const item = catalog.get(state.item_id);
      if (item) queue.push([false, item, state, state.direction]);
    }
  }
  const heard = queue.map(([, item]) => item);
  for (const state of warmup) {
    const item = catalog.get(state.item_id);
    if (item) heard.push(item);
  }
  const inSession = new Set(heard.map((item) => item.pt));
  const recordings = await audioIndex(db, heard, settings.tts_voice);
  if (tasks.length && tasks[0].mode === 'matching') {
    for (const pair of tasks[0].pairs as Record<string, unknown>[]) {
      pair.audio = recordings.get(pair.item_id as string)?.pt ?? null;
    }
  }
  for (const [isNew, item, state, direction] of queue) {
    const audio = recordings.get(item.id) ?? {};
    const mode = chooseMode(state, direction, enabled, item, 'pt' in audio, opts.aiConfigured);
    tasks.push({
      ...buildTask(catalog, tasks.length, item, direction, mode, isNew, resolvedDecks, state, Number(settings.desired_retention), audio, rand),
      opposites: shownOpposites(item, known, inSession),
    });
  }
  return { tasks, resolvedDecks };
}

// ── talie ────────────────────────────────────────────────────────────────
export function deckListed(deck: { is_shared: boolean }, counts: { total?: number } | undefined): boolean {
  if (!deck.is_shared) return true;
  return (counts?.total ?? 0) >= MIN_DECK_WORDS;
}

export interface DeckCounts {
  items: number;
  total: number;
  due: number;
  learned: number;
  untouched: number;
}

export function deckCounts(catalog: Catalog, states: StateRow[], now: number): Map<string, DeckCounts> {
  const nowIso = iso(now);
  const byItem = new Map<string, StateRow[]>();
  for (const s of states) (byItem.get(s.item_id) ?? byItem.set(s.item_id, []).get(s.item_id)!).push(s);
  const out = new Map<string, DeckCounts>();
  for (const [deckId, links] of catalog.linksByDeck) {
    const itemIds = new Set(links.map((l) => l.item_id));
    let total = 0;
    let due = 0;
    let learned = 0;
    let started = 0;
    for (const itemId of itemIds) {
      const item = catalog.get(itemId);
      if (!item || !isWord(item)) continue;
      total += 1;
      const own = byItem.get(itemId) ?? [];
      if (own.length) started += 1;
      if (own.some((s) => !s.suspended && s.due <= nowIso)) due += 1;
      if (own.some((s) => s.direction === 'recognition' && s.state === 'review')) learned += 1;
    }
    out.set(deckId, { items: itemIds.size, total, due, learned, untouched: total - started });
  }
  return out;
}

/** Liczniki talii jednym zapytaniem SQL — bez wczytywania słownika. */
export async function deckCountsSql(db: D1Database, userId: string, now: number): Promise<Map<string, DeckCounts>> {
  const rows = await all<any>(
    db,
    `WITH st AS (
       SELECT item_id,
              max(CASE WHEN suspended = 0 AND due <= ?2 THEN 1 ELSE 0 END) AS due,
              max(CASE WHEN direction = 'recognition' AND state = 'review' THEN 1 ELSE 0 END) AS learned
         FROM user_item_state WHERE user_id = ?1 GROUP BY item_id)
     SELECT di.deck_id,
            count(*) AS items,
            sum(CASE WHEN i.type = 'word' THEN 1 ELSE 0 END) AS total,
            sum(CASE WHEN i.type = 'word' THEN coalesce(st.due, 0) ELSE 0 END) AS due,
            sum(CASE WHEN i.type = 'word' THEN coalesce(st.learned, 0) ELSE 0 END) AS learned,
            sum(CASE WHEN i.type = 'word' AND st.item_id IS NOT NULL THEN 1 ELSE 0 END) AS started
       FROM deck_items di JOIN items i ON i.id = di.item_id LEFT JOIN st ON st.item_id = di.item_id
      GROUP BY di.deck_id`,
    userId,
    iso(now),
  );
  return new Map(
    rows.map((r) => [
      r.deck_id,
      { items: r.items, total: r.total, due: r.due, learned: r.learned, untouched: r.total - r.started },
    ]),
  );
}

export { userStates };

// ── quizy ────────────────────────────────────────────────────────────────
export async function buildQuiz(
  db: D1Database,
  catalog: Catalog,
  user: CurrentUser,
  opts: { count: number; deckIds?: string[] | null; level?: string | null; modes?: string[] | null; aiConfigured: boolean; rand?: Rand },
): Promise<Task[]> {
  const rand = opts.rand ?? Math.random;
  let allowed = (opts.modes && opts.modes.length ? opts.modes : ['mcq_pt_pl', 'mcq_pl_pt', 'typing']).filter((m) => m !== 'matching');
  if (!allowed.length) allowed = ['mcq_pt_pl'];

  const inDecks = opts.deckIds && opts.deckIds.length
    ? new Set(catalog.links.filter((l) => opts.deckIds!.includes(l.deck_id)).map((l) => l.item_id))
    : null;
  const base = [...catalog.items.values()].filter(
    (i) => i.verified && isWord(i) && (!opts.level || i.cefr_level === opts.level.toUpperCase()) && (inDecks === null || inDecks.has(i.id)),
  );
  const started = new Set(
    (await all<{ item_id: string }>(db, 'SELECT DISTINCT item_id FROM user_item_state WHERE user_id = ?', user.id)).map((r) => r.item_id),
  );
  const known = shuffle(base.filter((i) => started.has(i.id)), rand).slice(0, opts.count);
  if (known.length < opts.count) {
    const taken = new Set(known.map((i) => i.id));
    known.push(...shuffle(base.filter((i) => !taken.has(i.id)), rand).slice(0, opts.count - known.length));
  }
  const chosen = known.slice(0, opts.count);
  const recordings = await audioIndex(db, chosen, user.settings.tts_voice);
  const tasks: Task[] = [];
  for (const item of chosen) {
    const audio = recordings.get(item.id) ?? {};
    const feasible = allowed.filter((m) => supports(m, item, 'pt' in audio, opts.aiConfigured));
    const mode = randomChoice(feasible.length ? feasible : ['mcq_pt_pl'], rand);
    const direction = ['mcq_pl_pt', 'typing', 'word_bank'].includes(mode) ? 'production' : 'recognition';
    tasks.push(buildTask(catalog, tasks.length, item, direction, mode, false, opts.deckIds ?? null, null, 0.9, audio, rand));
  }
  return tasks;
}

