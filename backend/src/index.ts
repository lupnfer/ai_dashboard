import Fastify from 'fastify'
import cookie from '@fastify/cookie'
import multipart from '@fastify/multipart'
import fastifyStatic from '@fastify/static'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import { existsSync } from 'node:fs'
import { getDb } from './db/db.js'
import { runMigrations } from './db/migrate.js'
import { authRoutes, requireAuth } from './routes/auth.js'
import { categoryRoutes } from './routes/categories.js'
import { marketRoutes } from './routes/markets.js'
import { sourceRoutes } from './routes/sources.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const app = Fastify({ logger: true })

app.register(cookie, {})
app.register(multipart, { limits: { fileSize: 100 * 1024 * 1024 } })
app.decorate('requireAuth', requireAuth)

app.get('/api/health', async () => ({ status: 'ok' }))
app.register(authRoutes, { prefix: '/api/auth' })
app.register(categoryRoutes, { prefix: '/api/markets/:market/categories' })
app.register(marketRoutes, { prefix: '/api/markets/:market' })
app.register(sourceRoutes, { prefix: '/api/markets/:market/sources' })

const distDir = resolve(__dirname, '..', '..', 'frontend', 'dist')
if (existsSync(distDir)) {
  app.register(fastifyStatic, { root: distDir, prefix: '/' })
  app.setNotFoundHandler((req, reply) => {
    if (req.url.startsWith('/api/')) {
      reply.code(404).send({ error: '未找到' })
    } else {
      reply.sendFile('index.html')
    }
  })
}

const start = async () => {
  runMigrations(getDb())
  await app.listen({ port: 3000, host: '0.0.0.0' })
}
start()
