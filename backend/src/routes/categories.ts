import type { FastifyInstance } from 'fastify'
import { getDb } from '../db/db.js'
import { requireAuth } from './auth.js'
import { validateMarket } from './validate-market.js'

export async function categoryRoutes(app: FastifyInstance) {
  app.addHook('preHandler', validateMarket)

  app.get('/', async (req) => {
    const { market } = req.params as { market: string }
    return getDb().prepare('SELECT id, name, key, sort_order FROM categories WHERE market=? ORDER BY sort_order').all(market)
  })

  app.post('/', { preHandler: requireAuth }, async (req, reply) => {
    const { market } = req.params as { market: string }
    const { name, key } = req.body as { name: string; key?: string }
    if (!name) return reply.code(400).send({ error: '类别名必填' })
    const max = getDb().prepare('SELECT MAX(sort_order) m FROM categories WHERE market=?').get(market) as { m: number | null }
    try {
      const info = getDb().prepare('INSERT INTO categories (market, name, key, sort_order) VALUES (?, ?, ?, ?)').run(market, name, key ?? null, (max.m ?? -1) + 1)
      return reply.code(201).send({ id: info.lastInsertRowid, name, key: key ?? null, sort_order: (max.m ?? -1) + 1 })
    } catch {
      return reply.code(409).send({ error: '类别名或 key 已存在' })
    }
  })

  app.patch('/:id', { preHandler: requireAuth }, async (req, reply) => {
    const { market, id } = req.params as { market: string; id: string }
    const body = req.body as { name?: string; key?: string | null }
    const sets: string[] = []
    const args: unknown[] = []
    if (body.name !== undefined) { sets.push('name = ?'); args.push(body.name) }
    if (body.key !== undefined) { sets.push('key = ?'); args.push(body.key ?? null) }
    if (sets.length === 0) return reply.code(400).send({ error: '无更新字段' })
    args.push(Number(id), market)
    try {
      const result = getDb().prepare(`UPDATE categories SET ${sets.join(', ')} WHERE id = ? AND market = ?`).run(...args)
      if (result.changes === 0) return reply.code(404).send({ error: '类别不存在' })
    } catch {
      return reply.code(409).send({ error: '类别名或 key 已存在' })
    }
    return getDb().prepare('SELECT id, name, key, sort_order FROM categories WHERE id = ?').get(Number(id))
  })

  app.delete('/:id', { preHandler: requireAuth }, async (req, reply) => {
    const { market, id } = req.params as { market: string; id: string }
    const tx = getDb().transaction(() => {
      // Null out category on items that used this category
      getDb().prepare('UPDATE items SET category = NULL, updated_at = datetime(\'now\') WHERE market = ? AND category = (SELECT name FROM categories WHERE id = ? AND market = ?)').run(market, Number(id), market)
      const result = getDb().prepare('DELETE FROM categories WHERE id = ? AND market = ?').run(Number(id), market)
      return result.changes > 0
    })
    if (!tx()) return reply.code(404).send({ error: '类别不存在' })
    return { ok: true }
  })
}
