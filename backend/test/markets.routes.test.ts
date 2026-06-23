import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import Fastify from 'fastify'
import cookie from '@fastify/cookie'
import { openTestDb, closeDb, getDb } from '../src/db/db.js'
import { runMigrations } from '../src/db/migrate.js'
import { authRoutes, requireAuth } from '../src/routes/auth.js'
import { marketRoutes } from '../src/routes/markets.js'
import { categoryRoutes } from '../src/routes/categories.js'

function buildApp() {
  const app = Fastify()
  app.register(cookie, {})
  app.register(authRoutes, { prefix: '/api/auth' })
  app.register(categoryRoutes, { prefix: '/api/markets/:market/categories' })
  app.register(marketRoutes, { prefix: '/api/markets/:market' })
  app.decorate('requireAuth', requireAuth)
  return app
}

describe('market routes', () => {
  let app: ReturnType<typeof buildApp>
  let authCookie: string
  beforeEach(async () => {
    openTestDb(':memory:'); runMigrations(getDb())
    app = buildApp(); await app.ready()
    await app.inject({ method: 'POST', url: '/api/auth/register', payload: { username: 'u', password: 'secret123' } })
    const login = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { username: 'u', password: 'secret123' } })
    authCookie = login.headers['set-cookie']!.split(';')[0]
  })
  afterEach(() => { closeDb() })

  it('lists categories for a market (public)', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/markets/skills/categories' })
    expect(res.statusCode).toBe(200)
    expect(res.json().map((c: any) => c.name)).toEqual(['作业类', '业务类', '工具类'])
    expect(res.json().map((c: any) => c.key)).toEqual(['work', 'business', 'tool'])
  })

  it('adds a category with optional key when authed', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/markets/specs/categories', payload: { name: 'AI领域', key: 'ai' }, headers: { cookie: authCookie } })
    expect(res.statusCode).toBe(201)
    expect(res.json().key).toBe('ai')
  })

  it('edits a category key via PATCH when authed', async () => {
    const list = await app.inject({ method: 'GET', url: '/api/markets/skills/categories' })
    const id = list.json()[0].id
    const res = await app.inject({ method: 'PATCH', url: `/api/markets/skills/categories/${id}`, payload: { key: 'homework' }, headers: { cookie: authCookie } })
    expect(res.statusCode).toBe(200)
    expect(res.json().key).toBe('homework')
    expect(res.json().name).toBe('作业类')
  })

  it('rejects duplicate key via PATCH', async () => {
    const list = await app.inject({ method: 'GET', url: '/api/markets/skills/categories' })
    const id = list.json()[0].id
    const res = await app.inject({ method: 'PATCH', url: `/api/markets/skills/categories/${id}`, payload: { key: 'business' }, headers: { cookie: authCookie } })
    expect(res.statusCode).toBe(409)
  })

  it('deletes a category and nulls items that used it', async () => {
    const list = await app.inject({ method: 'GET', url: '/api/markets/skills/categories' })
    const id = list.json()[0].id
    const catName = list.json()[0].name
    // Insert an item using this category
    getDb().prepare('INSERT INTO items (market,name,source_type,repo_url,file_path,metadata,category) VALUES (?,?,?,?,?,?,?)').run('skills','x','github','u','f','{}',catName)
    const res = await app.inject({ method: 'DELETE', url: `/api/markets/skills/categories/${id}`, headers: { cookie: authCookie } })
    expect(res.statusCode).toBe(200)
    // Category gone
    const after = await app.inject({ method: 'GET', url: '/api/markets/skills/categories' })
    expect(after.json().map((c: any) => c.name)).not.toContain(catName)
    // Item's category nulled
    const item = await app.inject({ method: 'GET', url: '/api/markets/skills/items' })
    expect(item.json().items[0].category).toBeNull()
  })

  it('rejects category delete without auth', async () => {
    const res = await app.inject({ method: 'DELETE', url: '/api/markets/skills/categories/1' })
    expect(res.statusCode).toBe(401)
  })

  it('adds a category when authed (specs extensible)', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/markets/specs/categories', payload: { name: 'AI领域' }, headers: { cookie: authCookie } })
    expect(res.statusCode).toBe(201)
    const list = await app.inject({ method: 'GET', url: '/api/markets/specs/categories' })
    expect(list.json().map((c: any) => c.name)).toContain('AI领域')
  })

  it('rejects category add without auth', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/markets/specs/categories', payload: { name: 'X' } })
    expect(res.statusCode).toBe(401)
  })

  it('rejects manual categorize without auth', async () => {
    const id = getDb().prepare('INSERT INTO items (market,name,source_type,repo_url,file_path,metadata) VALUES (?,?,?,?,?,?)').run('specs','x','github','u','f','{}')
    const res = await app.inject({ method: 'PATCH', url: `/api/markets/specs/items/${id.lastInsertRowid}`, payload: { category: '通用' } })
    expect(res.statusCode).toBe(401)
  })

  it('manual categorize when authed', async () => {
    const id = getDb().prepare('INSERT INTO items (market,name,source_type,repo_url,file_path,metadata) VALUES (?,?,?,?,?,?)').run('specs','x','github','u','f','{}')
    const res = await app.inject({ method: 'PATCH', url: `/api/markets/specs/items/${id.lastInsertRowid}`, payload: { category: '通用' }, headers: { cookie: authCookie } })
    expect(res.statusCode).toBe(200)
    expect(res.json().category).toBe('通用')
  })

  it('rejects unknown category', async () => {
    const id = getDb().prepare('INSERT INTO items (market,name,source_type,repo_url,file_path,metadata) VALUES (?,?,?,?,?,?)').run('specs','x','github','u','f','{}')
    const res = await app.inject({ method: 'PATCH', url: `/api/markets/specs/items/${id.lastInsertRowid}`, payload: { category: '不存在' }, headers: { cookie: authCookie } })
    expect(res.statusCode).toBe(400)
  })

  it('lists items publicly with pagination', async () => {
    getDb().prepare('INSERT INTO items (market,name,source_type,repo_url,file_path,metadata,content_ref) VALUES (?,?,?,?,?,?,?)').run('skills','a','github','u','f','{}','s')
    const res = await app.inject({ method: 'GET', url: '/api/markets/skills/items?size=10' })
    expect(res.statusCode).toBe(200)
    expect(res.json().items).toHaveLength(1)
  })

  it('rejects unknown market with 404', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/markets/unknown/items' })
    expect(res.statusCode).toBe(404)
    expect(res.json().error).toBe('未知市场')
  })

  it('rejects unknown market on categories route', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/markets/unknown/categories' })
    expect(res.statusCode).toBe(404)
  })

  it('rejects manual categorize on skills (auto-categorized market)', async () => {
    const id = getDb().prepare('INSERT INTO items (market,name,source_type,repo_url,file_path,metadata) VALUES (?,?,?,?,?,?)').run('skills','x','github','u','f','{}')
    const res = await app.inject({ method: 'PATCH', url: `/api/markets/skills/items/${id.lastInsertRowid}`, payload: { category: '作业类' }, headers: { cookie: authCookie } })
    expect(res.statusCode).toBe(400)
    expect(res.json().error).toBe('skills 不支持手动归类')
  })

  it('allows metadata-only PATCH on skills', async () => {
    const id = getDb().prepare('INSERT INTO items (market,name,source_type,repo_url,file_path,metadata) VALUES (?,?,?,?,?,?)').run('skills','x','github','u','f','{}')
    const res = await app.inject({ method: 'PATCH', url: `/api/markets/skills/items/${id.lastInsertRowid}`, payload: { metadata: { foo: 'bar' } }, headers: { cookie: authCookie } })
    expect(res.statusCode).toBe(200)
  })
})
