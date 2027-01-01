/** Kiedy przypomnieć o nauce i co wtedy napisać. */
import type { Env } from '../env';
import { all, batch, bool, idList, stmt } from '../db';
import { logError } from '../log';
import { addDays, localDay, safeZone } from '../time';
import * as push from './push';
import { firstMeaning } from './speaking';
import { doneOn, gameHitsSql, streakFrom } from './stats';

/** Ile minut po porze przypomnienie ma jeszcze sens (np. po awarii). */
const LATE_MINUTES = 120;

export function localMinutes(now: number, zone: string): number {
  const text = new Intl.DateTimeFormat('en-GB', { timeZone: safeZone(zone), hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now);
  const [h, m] = text.split(':').map(Number);
  return h * 60 + m;
}

export function isDue(time: string, zone: string, lastSent: string | null, now: number): boolean {
  if (lastSent === localDay(now, zone)) return false;
  const [h, m] = time.split(':').map(Number);
  const late = localMinutes(now, zone) - (h * 60 + m);
  return late >= 0 && late < LATE_MINUTES;
}

const plural = (n: number, one: string, few: string, many: string) => {
  if (n === 1) return one;
  const tens = n % 100;
  const ones = n % 10;
  return ones >= 2 && ones <= 4 && !(tens >= 12 && tens <= 14) ? few : many;
};

export function compose(data: { left: number; streak: number; word: { pt: string; pl: string } | null }): push.Notice {
  const title = data.streak >= 2 ? `${data.streak} ${plural(data.streak, 'dzień', 'dni', 'dni')} z rzędu. Dziś też?` : 'Kilka minut portugalskiego?';
  const word = data.word ? `Pamiętasz, co znaczy „${data.word.pt}”? ` : '';
  return { title, body: `${word}Do celu brakuje ${data.left} ${data.left === 1 ? 'karty' : 'kart'}.`, url: '/' };
}

interface Row {
  user_id: string;
  time: string;
  last_sent: string | null;
  timezone: string;
  daily_goal: number;
}

/** Jedno przejście crona: kto ma teraz porę, a nie zrobił jeszcze celu. */
export async function sendDue(env: Env, now = Date.now()): Promise<{ sent: number; skipped: number }> {
  const db = env.DB;
  const rows = await all<Row>(
    db,
    `SELECT r.user_id, r.time, r.last_sent, u.timezone, coalesce(s.daily_goal, 25) AS daily_goal
       FROM reminders r JOIN users u ON u.id = r.user_id LEFT JOIN user_settings s ON s.user_id = r.user_id`,
  );
  const due = rows.filter((r) => isDue(r.time, r.timezone, r.last_sent, now));
  let sent = 0;
  let skipped = 0;
  for (const row of due) {
    const today = localDay(now, row.timezone);
    const days = await all<{ date: string; reviews_count: number; game_hits: number; goal_met: number }>(
      db,
      `SELECT d.date, d.reviews_count, d.goal_met, ${gameHitsSql('d.user_id', 'd.date')} AS game_hits
         FROM daily_stats d WHERE d.user_id = ? AND d.date >= ?`,
      row.user_id,
      addDays(today, -400),
    );
    const current = days.find((d) => d.date === today);
    // Zapis przed wysyłką: gdyby coś padło, lepiej pominąć dzień niż przypomnieć dwa razy.
    await batch(db, [stmt(db, 'UPDATE reminders SET last_sent = ? WHERE user_id = ?', today, row.user_id)]);
    if (current && bool(current.goal_met)) {
      skipped += 1;
      continue;
    }
    const [word] = await all<{ pt: string; pl: string; article: string | null }>(
      db,
      `SELECT i.pt, i.pl, i.article FROM user_item_state s JOIN items i ON i.id = s.item_id
        WHERE s.user_id = ? AND s.direction = 'recognition' AND s.suspended = 0 AND i.type = 'word'
        ORDER BY coalesce(s.stability, 0) > 7, random() LIMIT 1`,
      row.user_id,
    );
    const streak = streakFrom(new Set(days.filter((d) => bool(d.goal_met)).map((d) => d.date)), today);
    const notice = compose({
      left: Math.max(row.daily_goal - doneOn(current), 1),
      streak,
      word: word ? { pt: word.article ? `${word.article} ${word.pt}` : word.pt, pl: firstMeaning(word.pl) } : null,
    });
    sent += await sendToUser(env, row.user_id, notice);
  }
  return { sent, skipped };
}

/** Na wszystkie urządzenia konta; te, które wycofały zgodę, znikają z listy. */
export async function sendToUser(env: Env, userId: string, notice: push.Notice): Promise<number> {
  const targets = await all<push.Subscription>(env.DB, 'SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ?', userId);
  const results = await Promise.all(
    targets.map((target) =>
      push.send(env, target, notice).catch((exc) => {
        logError('Powiadomienie nie wyszło', exc);
        return 'failed' as const;
      }),
    ),
  );
  const gone = targets.filter((_, i) => results[i] === 'gone').map((t) => t.id);
  if (gone.length) {
    await env.DB.prepare('DELETE FROM push_subscriptions WHERE id IN (SELECT value FROM json_each(?))').bind(idList(gone)).run();
  }
  const failed = results.filter((r) => r === 'failed').length;
  if (failed) logError('Usługa powiadomień odrzuciła wiadomość', new Error(`${failed} z ${targets.length}`));
  return results.filter((r) => r === 'sent').length;
}
