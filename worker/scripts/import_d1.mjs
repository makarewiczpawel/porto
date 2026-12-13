// Wgrywa zrzut z export_postgres.py do Workera przez /api/admin/import.
//
//   PORTO_API=https://api-porto.example ADMIN_IMPORT_KEY=... node worker/scripts/import_d1.mjs OUT_DIR [--audio]
//
// Tabele idą w kolejności kluczy obcych, porcjami po 200 wierszy (pierwsza
// porcja czyści tabelę). Z flagą --audio wgrywa też pliki MP3 do R2,
// pomijając te, które już tam są.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const [dir, ...flags] = process.argv.slice(2);
const api = process.env.PORTO_API ?? 'http://127.0.0.1:8787';
const key = process.env.ADMIN_IMPORT_KEY;
if (!dir || !key) throw new Error('Użycie: ADMIN_IMPORT_KEY=... node import_d1.mjs KATALOG [--audio]');
const headers = { 'x-admin-key': key, 'content-type': 'application/json' };

const TABLES = [
  'users', 'user_settings', 'items', 'examples', 'decks', 'deck_items', 'study_sessions', 'user_item_state', 'reviews',
  'daily_stats', 'speaking_rounds', 'quizzes', 'quiz_attempts', 'quiz_answers', 'audio_assets', 'ai_generation_jobs', 'ai_cache',
];
// Czyszczenie od końca, żeby nie potknąć się o klucze obce.
for (const table of [...TABLES].reverse()) {
  const res = await fetch(`${api}/api/admin/import`, { method: 'POST', headers, body: JSON.stringify({ table, rows: [], truncate: true }) });
  if (!res.ok) throw new Error(`${table}: ${res.status} ${await res.text()}`);
}
for (const table of TABLES) {
  const file = join(dir, `${table}.json`);
  if (!existsSync(file)) continue;
  const rows = JSON.parse(readFileSync(file, 'utf-8'));
  // study_sessions i quiz_attempts mają duże pola JSON — mniejsze porcje.
  const size = ['study_sessions', 'quiz_attempts', 'ai_generation_jobs'].includes(table) ? 20 : 200;
  for (let i = 0; i < rows.length; i += size) {
    const res = await fetch(`${api}/api/admin/import`, { method: 'POST', headers, body: JSON.stringify({ table, rows: rows.slice(i, i + size) }) });
    if (!res.ok) throw new Error(`${table}@${i}: ${res.status} ${await res.text()}`);
  }
  console.log(`${table}: ${rows.length}`);
}
if (flags.includes('--audio')) {
  const audioDir = join(dir, 'audio');
  const files = readdirSync(audioDir).filter((f) => f.endsWith('.mp3'));
  let sent = 0;
  const queue = [...files];
  const worker = async () => {
    while (queue.length) {
      const file = queue.shift();
      const k = file.slice(0, 64);
      const head = await (await fetch(`${api}/api/admin/audio/${k}`, { headers })).json();
      if (head.exists) continue;
      const res = await fetch(`${api}/api/admin/audio/${k}`, { method: 'PUT', headers: { 'x-admin-key': key, 'content-type': 'audio/mpeg' }, body: readFileSync(join(audioDir, file)) });
      if (!res.ok) throw new Error(`${file}: ${res.status}`);
      sent += 1;
    }
  };
  await Promise.all(Array.from({ length: 12 }, worker));
  console.log(`audio: ${sent} nowych z ${files.length}`);
}
console.log(await (await fetch(`${api}/api/admin/counts`, { headers })).json());
