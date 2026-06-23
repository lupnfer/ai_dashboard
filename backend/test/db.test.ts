import { describe, it, expect, afterEach } from 'vitest'
import { openTestDb, closeDb } from '../src/db/db.js'
import { runMigrations } from '../src/db/migrate.js'

describe('db', () => {
  afterEach(() => closeDb())

  it('creates tables and seeds categories', () => {
    const db = openTestDb(':memory:')
    runMigrations(db)
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[]
    const names = tables.map((t) => t.name)
    expect(names).toContain('users')
    expect(names).toContain('sessions')
    expect(names).toContain('categories')
    expect(names).toContain('sources')
    expect(names).toContain('items')

    const cats = db.prepare('SELECT name FROM categories WHERE market=? ORDER BY sort_order').all('skills') as { name: string }[]
    expect(cats.map((c) => c.name)).toEqual(['作业类', '业务类', '工具类'])
  })
})
