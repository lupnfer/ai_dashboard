CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  market TEXT NOT NULL,
  name TEXT NOT NULL,
  key TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  UNIQUE(market, name)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_categories_key ON categories(market, key) WHERE key IS NOT NULL;

CREATE TABLE IF NOT EXISTS sources (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  market TEXT NOT NULL,
  repo_url TEXT NOT NULL,
  root_folder TEXT NOT NULL,
  last_scanned_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(market, repo_url, root_folder)
);

CREATE TABLE IF NOT EXISTS items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  market TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  category TEXT,
  source_type TEXT NOT NULL,
  repo_url TEXT,
  file_path TEXT,
  storage_path TEXT,
  content_ref TEXT,
  metadata TEXT,
  source_id INTEGER REFERENCES sources(id),
  created_by INTEGER REFERENCES users(id),
  scanned_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(market, repo_url, file_path)
);
CREATE INDEX IF NOT EXISTS idx_items_market_category ON items(market, category);
