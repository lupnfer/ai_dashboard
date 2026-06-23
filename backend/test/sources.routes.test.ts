import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import cookie from '@fastify/cookie'
import { openTestDb, closeDb, getDb } from '../src/db/db.js'
import { runMigrations } from '../src/db/migrate.js'
import { authRoutes, requireAuth } from '../src/routes/auth.js'
import { sourceRoutes } from '../src/routes/sources.js'
import { marketRoutes } from '../src/routes/markets.js'

const stubScanner = { scan: vi.fn().mockResolvedValue({
  items: [
    { name: 'a', metadata: { category: '作业类' }, repoUrl: 'https://github.com/o/r', filePath: 'skills/a.yaml', contentRef: 's1' },
  ],
  errors: [],
}) }

function buildApp() {
  const app = Fastify()
  app.register(cookie, {})
  app.register(authRoutes, { prefix: '/api/auth' })
  app.register(marketRoutes, { prefix: '/api/markets/:market' })
  app.register(sourceRoutes, { prefix: '/api/markets/:market/sources', scannerFactory: () => stubScanner })
  app.decorate('requireAuth', requireAuth)
  return app
}

describe('sources routes', () => {
  let app: ReturnType<typeof buildApp>
  let authCookie: string
  beforeEach(async () => {
    openTestDb(':memory:'); runMigrations(getDb())
    stubScanner.scan.mockClear()
    app = buildApp(); await app.ready()
    await app.inject({ method: 'POST', url: '/api/auth/register', payload: { username: 'u', password: 'secret123' } })
    const login = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { username: 'u', password: 'secret123' } })
    authCookie = login.headers['set-cookie']!.split(';')[0]
  })
  afterEach(() => closeDb())

  it('registers and lists a source when authed', async () => {
    const reg = await app.inject({ method: 'POST', url: '/api/markets/skills/sources', payload: { repo_url: 'https://github.com/o/r', root_folder: 'skills' }, headers: { cookie: authCookie } })
    expect(reg.statusCode).toBe(201)
    const list = await app.inject({ method: 'GET', url: '/api/markets/skills/sources', headers: { cookie: authCookie } })
    expect(list.json()).toHaveLength(1)
  })

  it('scan runs scanner and upserts results', async () => {
    const reg = await app.inject({ method: 'POST', url: '/api/markets/skills/sources', payload: { repo_url: 'https://github.com/o/r', root_folder: 'skills' }, headers: { cookie: authCookie } })
    const id = reg.json().id
    const scan = await app.inject({ method: 'POST', url: `/api/markets/skills/sources/${id}/scan`, headers: { cookie: authCookie } })
    expect(scan.statusCode).toBe(200)
    expect(scan.json().added).toBe(1)
    expect(scan.json().scanned).toBe(1)
    expect(scan.json().errors).toEqual([])
    expect(stubScanner.scan).toHaveBeenCalledWith('https://github.com/o/r', 'skills')
    const items = await app.inject({ method: 'GET', url: '/api/markets/skills/items' })
    expect(items.json().items).toHaveLength(1)
  })

  it('scan passes through errors[] from scanner', async () => {
    stubScanner.scan.mockResolvedValueOnce({
      items: [{ name: 'a', metadata: { category: '作业类' }, repoUrl: 'https://github.com/o/r', filePath: 'skills/a.yaml', contentRef: 's1' }],
      errors: [{ path: 'skills/bad.yaml', reason: 'parse error' }],
    })
    const reg = await app.inject({ method: 'POST', url: '/api/markets/skills/sources', payload: { repo_url: 'https://github.com/o/r', root_folder: 'skills' }, headers: { cookie: authCookie } })
    const id = reg.json().id
    const scan = await app.inject({ method: 'POST', url: `/api/markets/skills/sources/${id}/scan`, headers: { cookie: authCookie } })
    expect(scan.statusCode).toBe(200)
    expect(scan.json().scanned).toBe(2)
    expect(scan.json().errors).toHaveLength(1)
    expect(scan.json().errors[0].path).toBe('skills/bad.yaml')
  })

  it('rejects source write without auth', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/markets/skills/sources', payload: { repo_url: 'u', root_folder: 's' } })
    expect(res.statusCode).toBe(401)
  })
})
