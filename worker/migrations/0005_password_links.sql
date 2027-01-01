-- Jednorazowe linki do ustawienia nowego hasła. W bazie leży tylko skrót
-- SHA-256 kodu z linku, więc sam wgląd w bazę nie pozwala wejść na konto.
CREATE TABLE password_links (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  used_at TEXT
);
