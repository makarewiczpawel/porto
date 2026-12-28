// Układa migrację z treścią (słowa, zdania, talie) z plików w worker/content/.
//
//   node scripts/build_content.mjs migrations/0003_more_words.sql
//
// Migracja tylko dodaje: istniejących słów, zdań i postępu nie rusza, a
// uruchomiona drugi raz nic nie zmieni. Raz zastosowanej migracji nie wolno
// przebudowywać — nowe słowa idą do nowych plików i nowej migracji.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const POS = { v: 'verb', adj: 'adj', adv: 'adv', conj: 'conj', prep: 'prep' };
const ARTICLES = { o: 'm', a: 'f', os: 'm', as: 'f' };
const CREATED = '2026-12-28T12:00:00.000Z';

export const uid = (key) => {
  const h = createHash('sha256').update(`porto:${key}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
const q = (value) => (value === null || value === undefined ? 'NULL' : typeof value === 'number' ? String(value) : `'${value.replace(/'/g, "''")}'`);
const lines = (path) => readFileSync(new URL(path, import.meta.url), 'utf8').split('\n').map((l) => l.trim()).filter(Boolean);

export function parseDecks(path = '../content/decks.txt') {
  const decks = [];
  for (const line of lines(path)) {
    if (line.startsWith('## ')) {
      const [slug, name, icon, level, description] = line.slice(3).split('|').map((x) => x.trim());
      decks.push({ slug, name, icon, level, description, words: [] });
    } else if (!line.startsWith('#')) {
      const parts = line.split('|').map((x) => x.trim());
      if (parts.length !== 5 || parts.some((x) => !x)) throw new Error(`Zły wiersz: ${line}`);
      const [kind, pt, pl, ex, exPl] = parts;
      const article = kind in ARTICLES ? kind : null;
      if (!article && !(kind in POS)) throw new Error(`Nieznany rodzaj: ${line}`);
      decks.at(-1).words.push({ pt, pl, article, gender: article ? ARTICLES[article] : null, pos: article ? 'noun' : POS[kind], ex, exPl });
    }
  }
  return decks;
}

export function parseSentences(path = '../content/sentences.txt') {
  return lines(path)
    .filter((l) => !l.startsWith('#'))
    .map((l) => {
      const parts = l.split('|').map((x) => x.trim());
      if (parts.length !== 3 || parts.some((x) => !x)) throw new Error(`Zły wiersz: ${l}`);
      const [pt, pl] = parts[0].split('#');
      return { pt, pl: pl ?? null, ex: parts[1], exPl: parts[2] };
    });
}

function build() {
  const out = [
    '-- Wygenerowane przez scripts/build_content.mjs z content/decks.txt i content/sentences.txt.',
    '-- Tylko dodaje: nowe słowa i talie oraz zdania do słów, które ich nie miały.',
  ];
  parseDecks().forEach((deck, index) => {
    const deckId = uid(`deck:${deck.slug}`);
    out.push(
      `INSERT OR IGNORE INTO decks (id, slug, name, description, cefr_level, icon, is_shared, position, created_at) VALUES (${[deckId, deck.slug, deck.name, deck.description, deck.level, deck.icon, 1, 40 + index, CREATED].map(q).join(', ')});`,
    );
    deck.words.forEach((w, position) => {
      const id = uid(`item:${w.pt}|${w.pl}`);
      // Takie samo słowo mogło już zostać dodane ręcznie — wtedy talia bierze tamto.
      const item = `(SELECT id FROM items WHERE pt = ${q(w.pt)} AND pl = ${q(w.pl)})`;
      out.push(
        `INSERT OR IGNORE INTO items (id, type, pt, pl, part_of_speech, gender, article, cefr_level, source, verified, created_at) VALUES (${[id, 'word', w.pt, w.pl, w.pos, w.gender, w.article, deck.level, 'seed', 1, CREATED].map(q).join(', ')});`,
        `INSERT OR IGNORE INTO deck_items (deck_id, item_id, position) SELECT ${q(deckId)}, id, ${position} FROM items WHERE pt = ${q(w.pt)} AND pl = ${q(w.pl)};`,
        `INSERT OR IGNORE INTO examples (id, item_id, pt, pl, source, created_at) VALUES (${q(uid(`ex:${w.pt}|${w.pl}`))}, ${item}, ${[w.ex, w.exPl, 'seed', CREATED].map(q).join(', ')});`,
      );
    });
  });
  for (const s of parseSentences()) {
    const meaning = s.pl ? ` AND i.pl LIKE ${q(`${s.pl}%`)}` : '';
    out.push(
      `INSERT OR IGNORE INTO examples (id, item_id, pt, pl, source, created_at) SELECT ${q(uid(`ex2:${s.pt}|${s.pl ?? ''}`))}, i.id, ${[s.ex, s.exPl, 'seed', CREATED].map(q).join(', ')} FROM items i WHERE i.type = 'word' AND i.pt = ${q(s.pt)}${meaning} AND NOT EXISTS (SELECT 1 FROM examples e WHERE e.item_id = i.id) LIMIT 1;`,
    );
  }
  return `${out.join('\n')}\n`;
}

if (process.argv[2]) {
  writeFileSync(process.argv[2], build());
  const decks = parseDecks();
  console.log(`${decks.length} talii, ${decks.reduce((n, d) => n + d.words.length, 0)} słów, ${parseSentences().length} zdań`);
}
