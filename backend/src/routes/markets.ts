import type { FastifyInstance } from 'fastify'
import { createReadStream } from 'node:fs'
import { MarketEngine } from '../markets/engine.js'
import { getMarket } from '../markets/registry.js'
import { getDb } from '../db/db.js'
import { saveUpload, resolveStoragePath } from '../services/storage.js'
import { requireAuth } from './auth.js'
import { validateMarket } from './validate-market.js'

export async function marketRoutes(app: FastifyInstance) {
  app.addHook('preHandler', validateMarket)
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
      if (!cfg.categoryStrategy.validateManual) {
        return reply.code(400).send({ error: `${market} 不支持手动归类` })
      }
      try { cfg.categoryStrategy.validateManual(body.category) }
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

  app.post('/items', { preHandler: requireAuth }, async (req, reply) => {
    const { market } = req.params as { market: string }
    if (market !== 'tools') return reply.code(404).send({ error: '仅 tools 支持上传' })
    let fileBuffer: Buffer | null = null
    let filename = 'upload'
    const fields: Record<string, string> = {}
    for await (const part of req.parts()) {
      if (part.type === 'file') {
        fileBuffer = await part.toBuffer()
        filename = part.filename
      } else if (part.type === 'field') {
        fields[(part as any).fieldname] = (part as any).value
      }
    }
    if (!fileBuffer) return reply.code(400).send({ error: '缺少文件' })
    // Validate category if provided
    let category: string | null = null
    if (fields.category) {
      const cfg = getMarket(market)
      try { category = cfg.categoryStrategy.validateManual?.(fields.category) ?? fields.category }
      catch { return reply.code(400).send({ error: '非法类别' }) }
    }
    const storagePath = saveUpload(filename, fileBuffer)
    const metadata: Record<string, unknown> = { version: fields.version, platform: fields.platform }
    const info = getDb().prepare(
      `INSERT INTO items (market, name, description, category, source_type, repo_url, file_path, storage_path, metadata, created_by, scanned_at)
       VALUES (?, ?, ?, ?, 'upload', ?, ?, ?, ?, ?, datetime('now'))`
    ).run(market, fields.name || filename, fields.description ?? null, category, fields.source_repo_url ?? null, filename, storagePath, JSON.stringify(metadata), req.user!.id)
    return reply.code(201).send(new MarketEngine(market).get(Number(info.lastInsertRowid)))
  })

  app.get('/items/:id/download', async (req, reply) => {
    const { market, id } = req.params as { market: string; id: string }
    const item = new MarketEngine(market).get(Number(id))
    if (!item?.storage_path) return reply.code(404).send({ error: '无可下载文件' })
    reply.header('Content-Disposition', `attachment; filename="${item.file_path ?? 'download'}"`)
    return reply.send(createReadStream(resolveStoragePath(item.storage_path)))
  })
}
