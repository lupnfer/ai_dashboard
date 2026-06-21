import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import Fastify from 'fastify'
import cookie from '@fastify/cookie'
import { openTestDb, closeDb, getDb } from '../src/db/db.js'
import { runMigrations } from '../src/db/migrate.js'
import { authRoutes, requireAuth } from '../src/routes/auth.js'

function buildApp() {
  const app = Fastify()
  app.register(cookie, {})
  app.register(authRoutes, { prefix: '/api/auth' })
  app.get('/api/protected', { preHandler: requireAuth }, async (req) => ({ ok: true, user: req.user }))
  return app
}

describe('auth', () => {
  beforeEach(() => { openTestDb(':memory:'); runMigrations(getDb()) })
  afterEach(() => { closeDb() })

  it('registers, logs in, and protects routes', async () => {
    const app = buildApp()
    await app.ready()
    const reg = await app.inject({ method: 'POST', url: '/api/auth/register', payload: { username: 'alice', password: 'secret123' } })
    expect(reg.statusCode).toBe(201)

    const login = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { username: 'alice', password: 'secret123' } })
    expect(login.statusCode).toBe(200)
    const cookieHeader = login.headers['set-cookie']
    expect(cookieHeader).toBeDefined()
    const sessCookie = cookieHeader!.split(';')[0]

    const denied = await app.inject({ method: 'GET', url: '/api/protected' })
    expect(denied.statusCode).toBe(401)

    const allowed = await app.inject({ method: 'GET', url: '/api/protected', headers: { cookie: sessCookie } })
    expect(allowed.statusCode).toBe(200)
    expect(allowed.json().user.username).toBe('alice')

    const wrong = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { username: 'alice', password: 'wrong' } })
    expect(wrong.statusCode).toBe(401)
  })
})
