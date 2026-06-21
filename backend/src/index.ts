import Fastify from 'fastify'
import cookie from '@fastify/cookie'
import { getDb } from './db/db.js'
import { runMigrations } from './db/migrate.js'
import { authRoutes, requireAuth } from './routes/auth.js'

const app = Fastify({ logger: true })

app.register(cookie, {})
app.register(authRoutes, { prefix: '/api/auth' })
app.decorate('requireAuth', requireAuth)

app.get('/api/health', async () => ({ status: 'ok' }))

const start = async () => {
  runMigrations(getDb())
  await app.listen({ port: 3000, host: '0.0.0.0' })
}
start()
