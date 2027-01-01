/**
 * Jednorazowy link do nowego hasła: `/haslo#<kod>`.
 *
 * Kod stoi po „#”, więc przeglądarka nie wysyła go przy otwieraniu strony i nie
 * trafia do logów. W bazie jest tylko jego skrót. Link wystawia właściciel
 * (wiersz w `password_links`, opis w README) — aplikacja nie ma do tego trasy.
 */
import { first, iso, stmt } from '../db';

export async function tokenHash(token: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Czyje jest konto z ważnego linku; null, gdy link zużyty, przeterminowany albo zmyślony. */
export async function linkOwner(db: D1Database, token: string, now: number) {
  return first<{ id: string; email: string; display_name: string }>(
    db,
    `SELECT u.id, u.email, u.display_name FROM password_links l JOIN users u ON u.id = l.user_id
      WHERE l.token_hash = ? AND l.used_at IS NULL AND l.expires_at > ?`,
    await tokenHash(token),
    iso(now),
  );
}

export const SET_PASSWORD_SQL = `UPDATE users SET password_hash = ?1, last_login_at = ?3
  WHERE id = (SELECT user_id FROM password_links WHERE token_hash = ?2 AND used_at IS NULL AND expires_at > ?3)`;
/** Zużywa też pozostałe linki tej osoby: po zmianie hasła żaden starszy nie ma prawa działać. */
export const USE_LINK_SQL = `UPDATE password_links SET used_at = ?2
  WHERE used_at IS NULL AND user_id = (SELECT user_id FROM password_links WHERE token_hash = ?1 AND used_at IS NULL AND expires_at > ?2)`;

/** Hasło i zużycie linku w jednej transakcji; false, gdy ktoś zdążył wcześniej. */
export async function usePasswordLink(db: D1Database, token: string, passwordHash: string, now: number): Promise<boolean> {
  const hash = await tokenHash(token);
  const [changed] = await db.batch([
    stmt(db, SET_PASSWORD_SQL, passwordHash, hash, iso(now)),
    stmt(db, USE_LINK_SQL, hash, iso(now)),
  ]);
  return changed.meta.changes === 1;
}
