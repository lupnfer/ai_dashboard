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
  const schema = readFileSync(resolve(__dirname, 'schema.sql'), 'utf8')
  db.exec(schema)

  // Migration: add `key` column to existing databases (idempotent)
  const cols = db.prepare('PRAGMA table_info(categories)').all() as { name: string }[]
  if (!cols.some((c) => c.name === 'key')) {
    db.exec('ALTER TABLE categories ADD COLUMN key TEXT')
  }

  // Seed categories (idempotent via INSERT OR IGNORE on UNIQUE(market, name))
  const insert = db.prepare('INSERT OR IGNORE INTO categories (market, name, key, sort_order) VALUES (?, ?, ?, ?)')
  for (const [market, cats] of Object.entries(SEED_CATEGORIES)) {
    cats.forEach((cat, i) => insert.run(market, cat.name, cat.key ?? null, i))
  }
}
