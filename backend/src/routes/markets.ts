import type { FastifyInstance } from 'fastify'
import { MarketEngine } from '../markets/engine.js'
import { getMarket } from '../markets/registry.js'
import { requireAuth } from './auth.js'

export async function marketRoutes(app: FastifyInstance) {
  app.get('/items', async (req) => {
    const { market } = req.params as { market: string }
    const q = req.query as Record<string, string | undefined>
    return new MarketEngine(market).list({
      category: q.category,
      q: q.q,
      page: q.page ? Number(q.page) : undefined,
      size: q.size ? Number(q.size) : undefined,
    })
  })

  app.get('/items/:id', async (req, reply) => {
    const { market, id } = req.params as { market: string; id: string }
    const item = new MarketEngine(market).get(Number(id))
    if (!item) return reply.code(404).send({ error: '未找到' })
    return item
  })

  app.patch('/items/:id', { preHandler: requireAuth }, async (req, reply) => {
    const { market, id } = req.params as { market: string; id: string }
    const body = req.body as { category?: string; metadata?: Record<string, unknown> }
    const cfg = getMarket(market)
    if (body.category !== undefined) {
      try { cfg.categoryStrategy.validateManual?.(body.category) }
      catch { return reply.code(400).send({ error: '非法类别' }) }
    }
    new MarketEngine(market).update(Number(id), body)
    return new MarketEngine(market).get(Number(id))
  })

  app.delete('/items/:id', { preHandler: requireAuth }, async (req) => {
    const { market, id } = req.params as { market: string; id: string }
    new MarketEngine(market).delete(Number(id))
    return { ok: true }
  })
}
