import Database from 'better-sqlite3'
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

type DB = Database.Database

let instance: DB | null = null

export function getDb(path = 'data/board.db'): DB {
  if (!instance) {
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
