import { getDb } from '../db/db.js'
import type { RawItem } from './types.js'

export interface Item {
  id: number
  market: string
  name: string
  description: string | null
  category: string | null
  source_type: string
  repo_url: string | null
  file_path: string | null
  storage_path: string | null
  content_ref: string | null
  metadata: Record<string, unknown> | null
  source_id: number | null
  created_by: number | null
  scanned_at: string | null
  created_at: string
  updated_at: string
}

export interface ListParams {
  category?: string
  q?: string
  page?: number
  size?: number
}

export interface ListResult {
  items: Item[]
  total: number
  page: number
  size: number
}

export interface UpsertResult {
  added: number
  updated: number
  skipped: number
}

export class MarketEngine {
  constructor(public readonly market: string) {}

  list(params: ListParams): ListResult {
    const page = params.page ?? 1
    const size = params.size ?? 24
    const where: string[] = ['market = ?']
    const args: unknown[] = [this.market]
    if (params.category === '__none__') {
      where.push('category IS NULL')
    } else if (params.category) {
      where.push('category = ?')
      args.push(params.category)
    }
    if (params.q) {
      where.push('(name LIKE ? OR description LIKE ?)')
      args.push(`%${params.q}%`, `%${params.q}%`)
    }
    const clause = where.join(' AND ')
    const total = (getDb().prepare(`SELECT COUNT(*) c FROM items WHERE ${clause}`).get(...args) as { c: number }).c
    const rows = getDb().prepare(
      `SELECT * FROM items WHERE ${clause} ORDER BY updated_at DESC LIMIT ? OFFSET ?`
    ).all(...args, size, (page - 1) * size) as any[]
    return { items: rows.map(parseItem), total, page, size }
  }

  get(id: number): Item | null {
    const row = getDb().prepare('SELECT * FROM items WHERE id = ? AND market = ?').get(id, this.market) as any
    return row ? parseItem(row) : null
  }

  upsertMany(raws: RawItem[], sourceId?: number, createdBy?: number, resolveCategory?: (raw: RawItem) => string | null): UpsertResult {
    const result = { added: 0, updated: 0, skipped: 0 }
    const find = getDb().prepare('SELECT id FROM items WHERE market=? AND repo_url=? AND file_path=?')
    const insert = getDb().prepare(
      `INSERT INTO items (market, name, description, category, source_type, repo_url, file_path, storage_path, content_ref, metadata, source_id, created_by, scanned_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
    )
    const update = getDb().prepare(
      `UPDATE items SET name=?, description=?, category=?, content_ref=?, metadata=?, scanned_at=datetime('now'), updated_at=datetime('now') WHERE id=?`
    )
    const tx = getDb().transaction((items: RawItem[]) => {
      for (const raw of items) {
        const existing = find.get(this.market, raw.repoUrl ?? null, raw.filePath ?? null) as { id: number } | undefined
        const metaJson = JSON.stringify(raw.metadata ?? {})
        const category = resolveCategory ? resolveCategory(raw) : (typeof raw.metadata?.category === 'string' ? raw.metadata.category : null)
        if (!existing) {
          insert.run(this.market, raw.name, raw.description ?? null, category, raw.binaryPath ? 'upload' : 'github', raw.repoUrl ?? null, raw.filePath ?? null, raw.binaryPath ?? null, raw.contentRef ?? null, metaJson, sourceId ?? null, createdBy ?? null)
          result.added++
        } else {
          update.run(raw.name, raw.description ?? null, category, raw.contentRef ?? null, metaJson, existing.id)
          result.updated++
        }
      }
    })
    tx(raws)
    return result
  }

  update(id: number, patch: { category?: string; metadata?: Record<string, unknown> }): void {
    const sets: string[] = ['updated_at = datetime(\'now\')']
    const args: unknown[] = []
    if (patch.category !== undefined) { sets.push('category = ?'); args.push(patch.category) }
    if (patch.metadata !== undefined) { sets.push('metadata = ?'); args.push(JSON.stringify(patch.metadata)) }
    args.push(id, this.market)
    getDb().prepare(`UPDATE items SET ${sets.join(', ')} WHERE id = ? AND market = ?`).run(...args)
  }

  delete(id: number): void {
    getDb().prepare('DELETE FROM items WHERE id = ? AND market = ?').run(id, this.market)
  }
}

function parseItem(row: any): Item {
  return { ...row, metadata: row.metadata ? JSON.parse(row.metadata) : null }
}
