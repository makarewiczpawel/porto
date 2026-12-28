-- Przypomnienia o nauce. Tylko nowe tabele.

-- Urządzenia, które zgodziły się na powiadomienia (jedno konto może mieć kilka).
CREATE TABLE push_subscriptions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX ix_push_subscriptions_user ON push_subscriptions (user_id);

-- Pora przypomnienia w strefie użytkownika i dzień ostatniej wysyłki.
CREATE TABLE reminders (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  time TEXT NOT NULL,
  last_sent TEXT
);
