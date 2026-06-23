import type { FastifyInstance, FastifyPluginOptions } from 'fastify'
import { getDb } from '../db/db.js'
import { MarketEngine } from '../markets/engine.js'
import { getMarket } from '../markets/registry.js'
import { requireAuth } from './auth.js'
import { validateMarket } from './validate-market.js'
import type { RawItem, ScanResult } from '../markets/types.js'

export interface ScanDeps { scannerFactory?: () => { scan(repoUrl: string, rootFolder: string): Promise<ScanResult> } }

export async function sourceRoutes(app: FastifyInstance, opts: ScanDeps & FastifyPluginOptions) {
  app.addHook('preHandler', validateMarket)
  app.get('/', { preHandler: requireAuth }, async (req) => {
    const { market } = req.params as { market: string }
    return getDb().prepare('SELECT * FROM sources WHERE market=? ORDER BY created_at DESC').all(market)
  })

  app.post('/', { preHandler: requireAuth }, async (req, reply) => {
    const { market } = req.params as { market: string }
    const { repo_url, root_folder } = req.body as { repo_url: string; root_folder: string }
    if (!repo_url) return reply.code(400).send({ error: 'repo_url 必填' })
    try {
      const info = getDb().prepare('INSERT INTO sources (market, repo_url, root_folder) VALUES (?, ?, ?)').run(market, repo_url, root_folder ?? '')
      return reply.code(201).send({ id: info.lastInsertRowid, market, repo_url, root_folder: root_folder ?? '' })
    } catch {
      return reply.code(409).send({ error: '该来源已注册' })
    }
  })

  app.post('/:id/scan', { preHandler: requireAuth }, async (req, reply) => {
    const { market, id } = req.params as { market: string; id: string }
    const src = getDb().prepare('SELECT * FROM sources WHERE id=? AND market=?').get(id, market) as { id: number; repo_url: string; root_folder: string } | undefined
    if (!src) return reply.code(404).send({ error: '来源不存在' })
    const scanner = opts.scannerFactory ? opts.scannerFactory() : getMarket(market).sourceProvider
    let items: RawItem[] = []
    let errors: { path: string; reason: string }[] = []
    let rateLimited = false
    try {
      const result = await scanner.scan(src.repo_url, src.root_folder)
      items = result.items
      errors = result.errors
      rateLimited = result.rateLimited ?? false
    } catch (e: any) {
      if (e.rateLimited) return reply.code(429).header('Retry-After', e.retryAfter ?? '60').send({ error: 'GitHub API 限流' })
      return reply.code(400).send({ error: e.message })
    }
    const cfg = getMarket(market)
    const result = new MarketEngine(market).upsertMany(items, src.id, req.user!.id, cfg.categoryStrategy.deriveCategory.bind(cfg.categoryStrategy))
    getDb().prepare('UPDATE sources SET last_scanned_at = datetime(\'now\') WHERE id=?').run(id)
    return { scanned: items.length + errors.length, ...result, errors, rateLimited }
  })

  app.delete('/:id', { preHandler: requireAuth }, async (req) => {
    const { market, id } = req.params as { market: string; id: string }
    getDb().prepare('DELETE FROM sources WHERE id=? AND market=?').run(id, market)
    return { ok: true }
  })
}
