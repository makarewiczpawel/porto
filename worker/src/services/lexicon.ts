/** Wspólne reguły dopisywania do słownika — jak app/services/lexicon.py. */
import { first, iso, uuid } from '../db';
import { deckFromRow, type Deck } from './catalog';

export const DEFAULT_DECK_NAME = 'Moje słówka';
const ARTICLES = ['a', 'o', 'as', 'os', 'um', 'uma'];
const hex6 = (userId: string) => userId.replace(/-/g, '').slice(0, 6);

export function slugify(name: string, userId: string): string {
  const base = name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\x00-\x7f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${base || 'talia'}-${hex6(userId)}`;
}

export function splitArticle(pt: string, article: string | null | undefined): [string, string | null] {
  const text = pt.trim();
  const lowered = text.toLowerCase();
  if (article) {
    const prefix = `${article.trim().toLowerCase()} `;
    if (lowered.startsWith(prefix)) return [text.slice(prefix.length).trim(), article.trim()];
    return [text, article.trim()];
  }
  for (const candidate of ARTICLES) {
    if (lowered.startsWith(`${candidate} `)) return [text.slice(candidate.length + 1).trim(), candidate];
  }
  return [text, null];
}

/** Prywatna talia na wszystko dodane bez wskazania miejsca — zakładana przy pierwszej potrzebie. */
export async function defaultDeck(db: D1Database, userId: string): Promise<Deck> {
  const slug = `moje-${hex6(userId)}`;
  const found = await first(db, 'SELECT * FROM decks WHERE slug = ?', slug);
  if (found) return deckFromRow(found);
  const deck: Deck = {
    id: uuid(),
    slug,
    name: DEFAULT_DECK_NAME,
    description: 'Pozycje dodane ręcznie i zaimportowane.',
    cefr_level: null,
    icon: '✍️',
    is_shared: false,
    owner_id: userId,
    position: 100,
    created_at: iso(),
  };
  await insertDeck(db, deck);
  return deck;
}

export async function insertDeck(db: D1Database, deck: Deck) {
  await db
    .prepare(
      `INSERT INTO decks (id, slug, name, description, cefr_level, icon, is_shared, owner_id, position, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(deck.id, deck.slug, deck.name, deck.description, deck.cefr_level, deck.icon, deck.is_shared ? 1 : 0, deck.owner_id, deck.position, deck.created_at)
    .run();
}

export async function nextPosition(db: D1Database, deckId: string): Promise<number> {
  const row = await first<{ p: number }>(db, 'SELECT coalesce(max(position), -1) AS p FROM deck_items WHERE deck_id = ?', deckId);
  return Number(row?.p ?? -1) + 1;
}
