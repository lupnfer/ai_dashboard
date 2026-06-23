import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import Fastify from 'fastify'
import cookie from '@fastify/cookie'
import multipart from '@fastify/multipart'
import { openTestDb, closeDb, getDb } from '../src/db/db.js'
import { runMigrations } from '../src/db/migrate.js'
import { authRoutes, requireAuth } from '../src/routes/auth.js'
import { marketRoutes } from '../src/routes/markets.js'
import { rmSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

function buildApp() {
  const app = Fastify()
  app.register(cookie, {})
  app.register(multipart, { limits: { fileSize: 1024 * 1024 } })
  app.register(authRoutes, { prefix: '/api/auth' })
  app.register(marketRoutes, { prefix: '/api/markets/:market' })
  app.decorate('requireAuth', requireAuth)
  return app
}

describe('tools routes', () => {
  let app: ReturnType<typeof buildApp>
  let authCookie: string
  const uploadDir = resolve(process.cwd(), 'data/uploads')
  beforeEach(async () => {
    openTestDb(':memory:'); runMigrations(getDb())
    app = buildApp(); await app.ready()
    await app.inject({ method: 'POST', url: '/api/auth/register', payload: { username: 'u', password: 'secret123' } })
    const login = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { username: 'u', password: 'secret123' } })
    authCookie = login.headers['set-cookie']!.split(';')[0]
  })
  afterEach(() => { closeDb(); rmSync(uploadDir, { recursive: true, force: true }) })

  it('uploads a tool binary and lists it', async () => {
    const form = new FormData()
    form.append('file', new Blob(['binary-content'], { type: 'application/octet-stream' }), 'tool.bin')
    form.append('name', 'mytool')
    form.append('version', '1.0')
    form.append('platform', 'linux')
    form.append('source_repo_url', 'https://github.com/o/r')
    const res = await app.inject({ method: 'POST', url: '/api/markets/tools/items', payload: form, headers: { cookie: authCookie } })
    expect(res.statusCode).toBe(201)
    const id = res.json().id
    const list = await app.inject({ method: 'GET', url: '/api/markets/tools/items' })
    expect(list.json().items).toHaveLength(1)
    const download = await app.inject({ method: 'GET', url: `/api/markets/tools/items/${id}/download` })
    expect(download.statusCode).toBe(200)
    expect(download.body).toBe('binary-content')
  })

  it('uploads a tool with a category from existing categories', async () => {
    // Add a category to tools market
    getDb().prepare('INSERT INTO categories (market, name, sort_order) VALUES (?, ?, ?)').run('tools', '命令行工具', 0)
    const form = new FormData()
    form.append('file', new Blob(['x']), 't.bin')
    form.append('name', 'mytool')
    form.append('category', '命令行工具')
    const res = await app.inject({ method: 'POST', url: '/api/markets/tools/items', payload: form, headers: { cookie: authCookie } })
    expect(res.statusCode).toBe(201)
    expect(res.json().category).toBe('命令行工具')
  })

  it('rejects upload with invalid category', async () => {
    const form = new FormData()
    form.append('file', new Blob(['x']), 't.bin')
    form.append('name', 't')
    form.append('category', '不存在的类别')
    const res = await app.inject({ method: 'POST', url: '/api/markets/tools/items', payload: form, headers: { cookie: authCookie } })
    expect(res.statusCode).toBe(400)
  })

  it('rejects upload without auth', async () => {
    const form = new FormData()
    form.append('file', new Blob(['x']), 't.bin')
    form.append('name', 't')
    const res = await app.inject({ method: 'POST', url: '/api/markets/tools/items', payload: form })
    expect(res.statusCode).toBe(401)
  })
})
