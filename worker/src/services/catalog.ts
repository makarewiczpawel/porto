/**
 * Słownik w pamięci żądania.
 *
 * Stary backend pytał bazę o każdy dystraktor osobno (do pięciu zapytań na
 * pytanie). W Workerze limit to 50 zapytań na całe żądanie, a cały słownik to
 * kilkaset krótkich wierszy — taniej wczytać go raz i liczyć w pamięci.
 */
import { all, bool, json } from '../db';

export interface Example {
  id: string;
  item_id: string;
  pt: string;
  pl: string;
  cloze_start: number | null;
  cloze_end: number | null;
  source: string;
  created_at: string;
}

export interface Item {
  id: string;
  type: string;
  pt: string;
  pl: string;
  pl_alt: string[] | null;
  pt_alt: string[] | null;
  variant: string;
  part_of_speech: string | null;
  gender: string | null;
  article: string | null;
  plural: string | null;
  ipa: string | null;
  reply_pt: string | null;
  reply_pl: string | null;
  cefr_level: string;
  notes: string | null;
  extra: unknown;
  source: string;
  verified: boolean;
  created_by: string | null;
  created_at: string;
  examples: Example[];
}

export interface Deck {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  cefr_level: string | null;
  icon: string | null;
  is_shared: boolean;
  owner_id: string | null;
  position: number;
  created_at: string;
}

export interface DeckLink {
  deck_id: string;
  item_id: string;
  position: number;
}

export const STUDIED_TYPE = 'word';
export const isWord = (item: Item) => item.type === STUDIED_TYPE;

/** Rzeczownik uczy się z rodzajnikiem — „casa” i „a casa” to nie to samo. */
export const displayPt = (item: Pick<Item, 'article' | 'pt'>) => (item.article ? `${item.article} ${item.pt}` : item.pt);

export function itemFromRow(row: any, examples: Example[] = []): Item {
  return {
    ...row,
    pl_alt: json<string[] | null>(row.pl_alt, null),
    pt_alt: json<string[] | null>(row.pt_alt, null),
    extra: json(row.extra, null),
    verified: bool(row.verified),
    examples,
  };
}

export const deckFromRow = (row: any): Deck => ({ ...row, is_shared: bool(row.is_shared) });

export class Catalog {
  items = new Map<string, Item>();
  decks = new Map<string, Deck>();
  links: DeckLink[] = [];
  linksByItem = new Map<string, DeckLink[]>();
  linksByDeck = new Map<string, DeckLink[]>();

  get(id: string) {
    return this.items.get(id);
  }
  /** Talie widoczne dla użytkownika: wspólne i jego własne. */
  visibleDeck(deckId: string, userId: string) {
    const deck = this.decks.get(deckId);
    return deck !== undefined && (deck.is_shared || deck.owner_id === userId);
  }
}

/** Wczytuje słownik czterema zapytaniami w jednej partii. */
export async function loadCatalog(db: D1Database): Promise<Catalog> {
  const [items, examples, decks, links] = await db.batch([
    db.prepare('SELECT * FROM items'),
    db.prepare('SELECT * FROM examples ORDER BY created_at, id'),
    db.prepare('SELECT * FROM decks'),
    db.prepare('SELECT deck_id, item_id, position FROM deck_items'),
  ]);
  const catalog = new Catalog();
  const byItem = new Map<string, Example[]>();
  for (const ex of (examples.results ?? []) as unknown as Example[]) {
    const list = byItem.get(ex.item_id);
    if (list) list.push(ex);
    else byItem.set(ex.item_id, [ex]);
  }
  for (const row of items.results ?? []) {
    const item = itemFromRow(row, byItem.get((row as any).id) ?? []);
    catalog.items.set(item.id, item);
  }
  for (const row of decks.results ?? []) {
    const deck = deckFromRow(row);
    catalog.decks.set(deck.id, deck);
  }
  catalog.links = (links.results ?? []) as unknown as DeckLink[];
  for (const link of catalog.links) {
    (catalog.linksByItem.get(link.item_id) ?? catalog.linksByItem.set(link.item_id, []).get(link.item_id)!).push(link);
    (catalog.linksByDeck.get(link.deck_id) ?? catalog.linksByDeck.set(link.deck_id, []).get(link.deck_id)!).push(link);
  }
  return catalog;
}

/** Pojedyncza pozycja z przykładami — dla ekranów, które nie potrzebują całości. */
export async function loadItem(db: D1Database, itemId: string): Promise<Item | null> {
  const [items, examples] = await db.batch([
    db.prepare('SELECT * FROM items WHERE id = ?').bind(itemId),
    db.prepare('SELECT * FROM examples WHERE item_id = ? ORDER BY created_at, id').bind(itemId),
  ]);
  const row = items.results?.[0];
  if (!row) return null;
  return itemFromRow(row, (examples.results ?? []) as unknown as Example[]);
}

export async function loadItems(db: D1Database, ids: string[]): Promise<Item[]> {
  if (!ids.length) return [];
  const list = JSON.stringify(ids);
  const [items, examples] = await db.batch([
    db.prepare('SELECT * FROM items WHERE id IN (SELECT value FROM json_each(?))').bind(list),
    db.prepare('SELECT * FROM examples WHERE item_id IN (SELECT value FROM json_each(?)) ORDER BY created_at, id').bind(list),
  ]);
  const byItem = new Map<string, Example[]>();
  for (const ex of (examples.results ?? []) as unknown as Example[]) {
    (byItem.get(ex.item_id) ?? byItem.set(ex.item_id, []).get(ex.item_id)!).push(ex);
  }
  return (items.results ?? []).map((row: any) => itemFromRow(row, byItem.get(row.id) ?? []));
}

/** Losowa permutacja (Fisher–Yates), jak random.shuffle. */
export function shuffle<T>(list: T[], rand: () => number = Math.random): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

export const randomChoice = <T>(list: T[], rand: () => number = Math.random): T => list[Math.floor(rand() * list.length)];

export { all };
