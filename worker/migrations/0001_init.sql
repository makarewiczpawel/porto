-- Schemat Porto w D1 (SQLite) — odpowiednik tabel z PostgreSQL na Railway.
--
-- Konwencje przeniesione z Postgresa:
--   UUID          -> TEXT, kanoniczny zapis z myślnikami, małe litery
--   timestamptz   -> TEXT ISO 8601 w UTC z milisekundami: 2026-12-13T08:00:00.000Z
--                    (porównania tekstowe działają, bo format jest stały)
--   date          -> TEXT 'YYYY-MM-DD'
--   JSONB/ARRAY   -> TEXT z JSON-em
--   boolean       -> INTEGER 0/1
--   numeric       -> REAL
-- Nagrania (bajty) mieszkają w R2; tutaj zostają tylko ich metadane.

PRAGMA foreign_keys = ON;

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'Europe/Warsaw',
  created_at TEXT NOT NULL,
  last_login_at TEXT
);
CREATE INDEX ix_users_email_lower ON users (lower(email));

CREATE TABLE user_settings (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  daily_goal INTEGER NOT NULL DEFAULT 25,
  new_per_day INTEGER NOT NULL DEFAULT 10,
  review_limit INTEGER NOT NULL DEFAULT 100,
  desired_retention REAL NOT NULL DEFAULT 0.90,
  enabled_modes TEXT NOT NULL,
  tts_voice TEXT NOT NULL DEFAULT 'pt-PT-Wavenet-A',
  tts_speed REAL NOT NULL DEFAULT 1.0,
  autoplay_audio INTEGER NOT NULL DEFAULT 1,
  accent_strict INTEGER NOT NULL DEFAULT 0,
  content_focus TEXT NOT NULL DEFAULT 'words',
  catch_up_until TEXT,
  catch_up_from INTEGER
);

CREATE TABLE items (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL DEFAULT 'word',
  pt TEXT NOT NULL,
  pl TEXT NOT NULL,
  pl_alt TEXT,
  pt_alt TEXT,
  variant TEXT NOT NULL DEFAULT 'pt-PT',
  part_of_speech TEXT,
  gender TEXT,
  article TEXT,
  plural TEXT,
  ipa TEXT,
  reply_pt TEXT,
  reply_pl TEXT,
  cefr_level TEXT NOT NULL DEFAULT 'A1',
  notes TEXT,
  extra TEXT,
  source TEXT NOT NULL DEFAULT 'seed',
  verified INTEGER NOT NULL DEFAULT 1,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  CONSTRAINT uq_items_pt_pl UNIQUE (pt, pl)
);
CREATE INDEX ix_items_type ON items (type, verified);

CREATE TABLE examples (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  pt TEXT NOT NULL,
  pl TEXT NOT NULL,
  cloze_start INTEGER,
  cloze_end INTEGER,
  source TEXT NOT NULL DEFAULT 'seed',
  created_at TEXT NOT NULL
);
CREATE INDEX ix_examples_item ON examples (item_id, created_at);

CREATE TABLE decks (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  cefr_level TEXT,
  icon TEXT,
  is_shared INTEGER NOT NULL DEFAULT 1,
  owner_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE deck_items (
  deck_id TEXT NOT NULL REFERENCES decks(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (deck_id, item_id)
);
CREATE INDEX ix_deck_items_item ON deck_items (item_id);

CREATE TABLE user_item_state (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  direction TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'new',
  stability REAL,
  difficulty REAL,
  due TEXT NOT NULL,
  last_review_at TEXT,
  reps INTEGER NOT NULL DEFAULT 0,
  correct_reps INTEGER NOT NULL DEFAULT 0,
  lapses INTEGER NOT NULL DEFAULT 0,
  step INTEGER,
  suspended INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, item_id, direction)
);
CREATE INDEX ix_user_item_state_due ON user_item_state (user_id, due);

CREATE TABLE study_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  planned_count INTEGER NOT NULL DEFAULT 0,
  completed_count INTEGER NOT NULL DEFAULT 0,
  correct_count INTEGER NOT NULL DEFAULT 0,
  deck_ids TEXT,
  payload TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX ix_study_sessions_user ON study_sessions (user_id, finished_at);

CREATE TABLE reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  direction TEXT NOT NULL,
  session_id TEXT REFERENCES study_sessions(id) ON DELETE SET NULL,
  question_index INTEGER,
  mode TEXT NOT NULL,
  rating INTEGER NOT NULL,
  is_correct INTEGER NOT NULL,
  user_answer TEXT,
  elapsed_ms INTEGER NOT NULL DEFAULT 0,
  stability_after REAL,
  reviewed_at TEXT NOT NULL,
  CONSTRAINT uq_reviews_session_question UNIQUE (session_id, question_index, item_id, direction)
);
CREATE INDEX ix_reviews_user_time ON reviews (user_id, reviewed_at);
CREATE INDEX ix_reviews_session ON reviews (session_id);

CREATE TABLE daily_stats (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  reviews_count INTEGER NOT NULL DEFAULT 0,
  new_count INTEGER NOT NULL DEFAULT 0,
  correct_count INTEGER NOT NULL DEFAULT 0,
  time_spent_s INTEGER NOT NULL DEFAULT 0,
  goal_met INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, date)
);

CREATE TABLE speaking_rounds (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  good INTEGER NOT NULL DEFAULT 0,
  almost INTEGER NOT NULL DEFAULT 0,
  bad INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX ix_speaking_rounds_user ON speaking_rounds (user_id);

CREATE TABLE quizzes (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  config TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);
CREATE INDEX ix_quizzes_owner ON quizzes (owner_id);

CREATE TABLE quiz_attempts (
  id TEXT PRIMARY KEY,
  quiz_id TEXT REFERENCES quizzes(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT 'Szybki quiz',
  started_at TEXT NOT NULL,
  finished_at TEXT,
  score REAL,
  questions TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX ix_quiz_attempts_user ON quiz_attempts (user_id, finished_at);
CREATE INDEX ix_quiz_attempts_quiz ON quiz_attempts (quiz_id);

CREATE TABLE quiz_answers (
  id TEXT PRIMARY KEY,
  attempt_id TEXT NOT NULL REFERENCES quiz_attempts(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  question_index INTEGER NOT NULL,
  mode TEXT NOT NULL,
  user_answer TEXT,
  is_correct INTEGER NOT NULL DEFAULT 0,
  match TEXT,
  elapsed_ms INTEGER NOT NULL DEFAULT 0,
  rating INTEGER,
  answered_at TEXT NOT NULL
);
CREATE INDEX ix_quiz_answers_attempt ON quiz_answers (attempt_id);

-- Metadane nagrań; same pliki MP3 leżą w R2 pod kluczem audio/<cache_key>.mp3.
CREATE TABLE audio_assets (
  id TEXT PRIMARY KEY,
  cache_key TEXT NOT NULL UNIQUE,
  text TEXT NOT NULL,
  voice TEXT NOT NULL,
  speed REAL NOT NULL DEFAULT 1.0,
  mime TEXT NOT NULL DEFAULT 'audio/mpeg',
  size INTEGER NOT NULL DEFAULT 0,
  provider TEXT NOT NULL DEFAULT 'google',
  char_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX ix_audio_assets_created ON audio_assets (created_at);

CREATE TABLE ai_generation_jobs (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  kind TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ready',
  model TEXT NOT NULL,
  prompt TEXT NOT NULL DEFAULT '',
  result TEXT,
  error TEXT,
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  cost_usd REAL NOT NULL DEFAULT 0,
  deck_id TEXT REFERENCES decks(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX ix_ai_jobs_created_at ON ai_generation_jobs (created_at);
CREATE INDEX ix_ai_jobs_user ON ai_generation_jobs (user_id, kind);

CREATE TABLE ai_cache (
  id TEXT PRIMARY KEY,
  cache_key TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL,
  payload TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- Limity żądań (logowanie, AI). W pamięci izolatu nie da się ich trzymać:
-- Worker ma wiele krótkotrwałych instancji, więc licznik musi być wspólny.
CREATE TABLE rate_hits (
  bucket TEXT NOT NULL,
  hit_at INTEGER NOT NULL
);
CREATE INDEX ix_rate_hits ON rate_hits (bucket, hit_at);
