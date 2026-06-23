import type { FastifyRequest, FastifyReply } from 'fastify'

const VALID = new Set(['skills', 'specs', 'tools'])

export async function validateMarket(req: FastifyRequest, reply: FastifyReply) {
  const { market } = req.params as { market: string }
  if (!VALID.has(market)) {
    reply.code(404).send({ error: '未知市场' })
    return
  }
}
