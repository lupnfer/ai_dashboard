import type Database from 'better-sqlite3'
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

type DB = Database.Database

const __dirname = dirname(fileURLToPath(import.meta.url))

const SEED_CATEGORIES: Record<string, string[]> = {
  skills: ['作业类', '业务类', '工具类'],
  specs: ['通用', '软件架构', 'web领域', '协议领域'],
  tools: [],
}

export function runMigrations(db: DB): void {
  const schema = readFileSync(resolve(__dirname, 'schema.sql'), 'utf8')
  db.exec(schema)
  const insert = db.prepare('INSERT OR IGNORE INTO categories (market, name, sort_order) VALUES (?, ?, ?)')
  for (const [market, names] of Object.entries(SEED_CATEGORIES)) {
    names.forEach((name, i) => insert.run(market, name, i))
  }
}
