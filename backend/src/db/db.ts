import Database from 'better-sqlite3'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

type DB = Database.Database

let instance: DB | null = null

export function getDb(path = 'data/board.db'): DB {
  if (!instance) {
    if (path !== ':memory:') {
      mkdirSync(dirname(path), { recursive: true })
    }
    instance = new Database(path)
    instance.pragma('journal_mode = WAL')
  }
  return instance
}

export function openTestDb(path: string): DB {
  instance = new Database(path)
  return instance
}

export function closeDb(): void {
  if (instance) {
    instance.close()
    instance = null
  }
}
