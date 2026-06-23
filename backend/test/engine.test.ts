import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { openTestDb, closeDb, getDb } from '../src/db/db.js'
import { runMigrations } from '../src/db/migrate.js'
import { MarketEngine } from '../src/markets/engine.js'
import type { RawItem } from '../src/markets/types.js'

describe('MarketEngine', () => {
  let engine: MarketEngine
  beforeEach(() => {
    openTestDb(':memory:'); runMigrations(getDb())
    engine = new MarketEngine('skills')
  })
  afterEach(() => closeDb())

  it('upserts items and lists them', () => {
    const raw: RawItem = { name: 'skill1', metadata: { category: '作业类' }, repoUrl: 'https://github.com/o/r', filePath: 'a.yaml', contentRef: 'sha1' }
    const res = engine.upsertMany([raw], undefined, undefined)
    expect(res.added).toBe(1)
    const items = engine.list({}).items
    expect(items).toHaveLength(1)
    expect(items[0].name).toBe('skill1')
  })

  it('updates existing item when content_ref changes', () => {
    const raw: RawItem = { name: 'skill1', metadata: { category: '作业类' }, repoUrl: 'https://github.com/o/r', filePath: 'a.yaml', contentRef: 'sha1' }
    engine.upsertMany([raw])
    const updated: RawItem = { ...raw, contentRef: 'sha2', name: 'skill1-renamed' }
    const res = engine.upsertMany([updated])
    expect(res.added).toBe(0)
    expect(res.updated).toBe(1)
    expect(res.skipped).toBe(0)
    const items = engine.list({}).items
    expect(items[0].name).toBe('skill1-renamed')
  })

  it('updates existing item on re-scan (no skip)', () => {
    const raw: RawItem = { name: 'skill1', metadata: { category: '作业类' }, repoUrl: 'https://github.com/o/r', filePath: 'a.yaml', contentRef: 'sha1' }
    engine.upsertMany([raw])
    const res = engine.upsertMany([raw])
    expect(res.updated).toBe(1)
    expect(res.skipped).toBe(0)
  })

  it('filters by category and searches', () => {
    engine.upsertMany([
      { name: 'alpha', metadata: { category: '作业类' }, repoUrl: 'u', filePath: 'a', contentRef: '1' },
      { name: 'beta task', metadata: { category: '业务类' }, repoUrl: 'u', filePath: 'b', contentRef: '2' },
    ])
    expect(engine.list({ category: '作业类' }).items).toHaveLength(1)
    expect(engine.list({ q: 'task' }).items.map((i) => i.name)).toEqual(['beta task'])
  })

  it('filters for uncategorized items via __none__ sentinel', () => {
    engine.upsertMany([
      { name: 'categorized', metadata: { category: '作业类' }, repoUrl: 'u', filePath: 'a', contentRef: '1' },
      { name: 'uncategorized', metadata: {}, repoUrl: 'u', filePath: 'b', contentRef: '2' },
    ])
    const result = engine.list({ category: '__none__' })
    expect(result.items).toHaveLength(1)
    expect(result.items[0].name).toBe('uncategorized')
  })

  it('updates category manually', () => {
    engine.upsertMany([{ name: 'x', metadata: {}, repoUrl: 'u', filePath: 'f', contentRef: '1' }])
    const id = engine.list({}).items[0].id
    engine.update(id, { category: '业务类' })
    expect(engine.get(id)!.category).toBe('业务类')
  })

  it('deletes', () => {
    engine.upsertMany([{ name: 'x', metadata: {}, repoUrl: 'u', filePath: 'f', contentRef: '1' }])
    const id = engine.list({}).items[0].id
    engine.delete(id)
    expect(engine.list({}).items).toHaveLength(0)
  })
})
