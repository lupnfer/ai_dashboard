import type Database from 'better-sqlite3'
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

type DB = Database.Database

const __dirname = dirname(fileURLToPath(import.meta.url))

interface SeedCategory { name: string; key?: string }

const SEED_CATEGORIES: Record<string, SeedCategory[]> = {
  skills: [
    { name: '作业类', key: 'work' },
    { name: '业务类', key: 'business' },
    { name: '工具类', key: 'tool' },
  ],
  specs: [
    { name: '通用' },
    { name: '软件架构' },
    { name: 'web领域' },
    { name: '协议领域' },
  ],
  tools: [],
}

export function runMigrations(db: DB): void {
  // Migration: add `key` column to existing databases BEFORE running schema
  // (schema.sql creates an index on `key` which fails if the column is missing)
  const cols = db.prepare('PRAGMA table_info(categories)').all() as { name: string }[]
  if (cols.length > 0 && !cols.some((c) => c.name === 'key')) {
    db.exec('ALTER TABLE categories ADD COLUMN key TEXT')
  }

  const schema = readFileSync(resolve(__dirname, 'schema.sql'), 'utf8')
  db.exec(schema)

  // Seed categories (idempotent via INSERT OR IGNORE on UNIQUE(market, name))
  const insert = db.prepare('INSERT OR IGNORE INTO categories (market, name, key, sort_order) VALUES (?, ?, ?, ?)')
  const backfillKey = db.prepare('UPDATE categories SET key = ? WHERE market = ? AND name = ? AND key IS NULL')
  for (const [market, cats] of Object.entries(SEED_CATEGORIES)) {
    cats.forEach((cat, i) => {
      insert.run(market, cat.name, cat.key ?? null, i)
      if (cat.key) backfillKey.run(cat.key, market, cat.name)
    })
  }
}
