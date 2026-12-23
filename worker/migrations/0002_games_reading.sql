-- Gry i czytanki. Tylko nowe tabele — nic istniejącego się nie zmienia.

CREATE TABLE game_rounds (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  game TEXT NOT NULL,
  score INTEGER NOT NULL DEFAULT 0,
  correct INTEGER NOT NULL DEFAULT 0,
  wrong INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX ix_game_rounds_user ON game_rounds (user_id, game);

-- Czytanki ułożone przez model dla konkretnej osoby. Te wbudowane leżą
-- w kodzie (src/data/readings.ts) i nie mają tu wiersza.
CREATE TABLE readings (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  level TEXT NOT NULL,
  payload TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX ix_readings_user ON readings (user_id, created_at);

-- Przeczytane teksty. Ta sama czytanka liczy się raz dziennie.
CREATE TABLE reading_rounds (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reading_id TEXT NOT NULL,
  date TEXT NOT NULL,
  correct INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  CONSTRAINT uq_reading_rounds_day UNIQUE (user_id, reading_id, date)
);
