// Pobiera dane z działającego backendu na Railway (/api/admin/export) do
// katalogu w formacie export_postgres.py — razem z plikami nagrań.
//
//   SOURCE_API=https://api-porto.pmakarewicz.com ADMIN_EXPORT_KEY=... node worker/scripts/pull_railway.mjs OUT_DIR
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const [dir] = process.argv.slice(2);
const api = process.env.SOURCE_API ?? 'https://api-porto.pmakarewicz.com';
const key = process.env.ADMIN_EXPORT_KEY;
if (!dir || !key) throw new Error('Użycie: ADMIN_EXPORT_KEY=... node pull_railway.mjs KATALOG');
mkdirSync(join(dir, 'audio'), { recursive: true });

const TABLES = [
  'users', 'user_settings', 'items', 'examples', 'decks', 'deck_items', 'study_sessions', 'user_item_state', 'reviews',
  'daily_stats', 'speaking_rounds', 'quizzes', 'quiz_attempts', 'quiz_answers', 'audio_assets', 'ai_generation_jobs', 'ai_cache',
];
for (const table of TABLES) {
  const rows = [];
  for (let offset = 0; ; offset += 1000) {
    const res = await fetch(`${api}/api/admin/export/${table}?offset=${offset}&limit=1000`, { headers: { 'x-admin-key': key } });
    if (!res.ok) throw new Error(`${table}@${offset}: ${res.status} ${await res.text()}`);
    const page = await res.json();
    rows.push(...page.rows);
    if (rows.length >= page.total || !page.rows.length) break;
  }
  writeFileSync(join(dir, `${table}.json`), JSON.stringify(rows));
  console.log(`${table}: ${rows.length}`);
  if (table === 'audio_assets') {
    let fetched = 0;
    const queue = rows.map((r) => r.cache_key).filter((k) => !existsSync(join(dir, 'audio', `${k}.mp3`)));
    const worker = async () => {
      while (queue.length) {
        const k = queue.shift();
        const res = await fetch(`${api}/api/audio/${k}.mp3`);
        if (!res.ok) throw new Error(`audio ${k}: ${res.status}`);
        writeFileSync(join(dir, 'audio', `${k}.mp3`), Buffer.from(await res.arrayBuffer()));
        fetched += 1;
      }
    };
    await Promise.all(Array.from({ length: 8 }, worker));
    console.log(`  nagrania pobrane: ${fetched}`);
  }
}
