import type { FastifyInstance } from 'fastify'
import { getDb } from '../db/db.js'
import { requireAuth } from './auth.js'
import { validateMarket } from './validate-market.js'

export async function categoryRoutes(app: FastifyInstance) {
  app.addHook('preHandler', validateMarket)
  app.get('/', async (req) => {
    const { market } = req.params as { market: string }
    return getDb().prepare('SELECT id, name, sort_order FROM categories WHERE market=? ORDER BY sort_order').all(market)
  })

  app.post('/', { preHandler: requireAuth }, async (req, reply) => {
    const { market } = req.params as { market: string }
    const { name } = req.body as { name: string }
    if (!name) return reply.code(400).send({ error: '类别名必填' })
    const max = getDb().prepare('SELECT MAX(sort_order) m FROM categories WHERE market=?').get(market) as { m: number | null }
    try {
      const info = getDb().prepare('INSERT INTO categories (market, name, sort_order) VALUES (?, ?, ?)').run(market, name, (max.m ?? -1) + 1)
      return reply.code(201).send({ id: info.lastInsertRowid, name, sort_order: (max.m ?? -1) + 1 })
    } catch {
      return reply.code(409).send({ error: '类别已存在' })
    }
  })
}
