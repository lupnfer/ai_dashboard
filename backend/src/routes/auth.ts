import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import { getDb } from '../db/db.js'
import { hashPassword, verifyPassword, createSession, verifySession, destroySession } from '../auth/session.js'

const COOKIE = 'sid'

export async function requireAuth(req: FastifyRequest, reply: FastifyReply) {
  const token = req.cookies?.[COOKIE]
  const user = token ? verifySession(token) : null
  if (!user) {
    reply.code(401).send({ error: '未登录' })
    return
  }
  req.user = user
}

export async function authRoutes(app: FastifyInstance) {
  app.post('/register', async (req, reply) => {
    const { username, password } = req.body as { username: string; password: string }
    if (!username || !password || password.length < 6) {
      return reply.code(400).send({ error: '用户名或密码不合法' })
    }
    const exists = getDb().prepare('SELECT id FROM users WHERE username = ?').get(username)
    if (exists) return reply.code(409).send({ error: '用户名已存在' })
    const info = getDb().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(username, hashPassword(password))
    const token = createSession(Number(info.lastInsertRowid))
    reply.setCookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', path: '/' })
    return reply.code(201).send({ id: info.lastInsertRowid, username })
  })

  app.post('/login', async (req, reply) => {
    const { username, password } = req.body as { username: string; password: string }
    const row = getDb().prepare('SELECT id, password_hash FROM users WHERE username = ?').get(username) as { id: number; password_hash: string } | undefined
    if (!row || !verifyPassword(password, row.password_hash)) {
      return reply.code(401).send({ error: '用户名或密码错误' })
    }
    const token = createSession(row.id)
    reply.setCookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', path: '/' })
    return { id: row.id, username }
  })

  app.post('/logout', async (req, reply) => {
    const token = req.cookies?.[COOKIE]
    if (token) destroySession(token)
    reply.clearCookie(COOKIE, { path: '/' })
    return { ok: true }
  })

  app.get('/me', async (req, reply) => {
    const token = req.cookies?.[COOKIE]
    const user = token ? verifySession(token) : null
    if (!user) return reply.code(401).send({ error: '未登录' })
    return user
  })
}
