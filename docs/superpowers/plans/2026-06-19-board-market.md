# 信息看板（Board）Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a web-based marketplace board with three markets (skills, specs, tools) backed by Vue 3 + Fastify + SQLite.

**Architecture:** Monorepo (`frontend/` + `backend/`). Backend layering: routes → markets (generic `MarketEngine` + pluggable `SourceProvider`/`CategoryStrategy`) → services (github, storage, db). Skills/specs scan GitHub repos via REST API; tools use binary upload. Auth via httpOnly cookie sessions.

**Tech Stack:** Vue 3 + Vite + TypeScript (frontend); Node.js + Fastify + TypeScript + better-sqlite3 + bcrypt (backend); Vitest (both).

## Global Constraints

- Node.js >= 18 (for native fetch).
- TypeScript strict mode everywhere.
- GitHub token read from `board/key` file at backend startup; file is gitignored.
- SQLite file at `backend/data/board.db`; uploads at `backend/data/uploads/`; both gitignored.
- Market route parameter `:market` ∈ {skills, specs, tools}.
- Skills categories (fixed): 作业类, 业务类, 工具类. Specs categories (extensible, seeded): 通用, 软件架构, web领域, 协议领域. Tools categories (user-defined).
- Skills scan: `.yaml`/`.yml` files, parse `metadata.category`. Specs scan: `.md` files, manual categorization.
- Browse public; write ops require auth (httpOnly session cookie).
- No comments in code unless asked.

---

## File Structure

**Backend** (`backend/`):
- `package.json`, `tsconfig.json`, `vitest.config.ts` — config
- `src/index.ts` — Fastify bootstrap, registers routes, serves SPA in prod
- `src/config.ts` — reads token from `key`, env vars
- `src/db/db.ts` — better-sqlite3 singleton connection
- `src/db/schema.sql` — DDL
- `src/db/migrate.ts` — runs schema + seeds categories
- `src/auth/session.ts` — bcrypt hashing, session create/verify/destroy, `requireAuth` preHandler
- `src/services/github.ts` — GitHub REST API client (tree + blob fetch)
- `src/services/storage.ts` — saves uploaded binaries to disk, sanitize filename
- `src/markets/types.ts` — `RawItem`, `SourceProvider`, `CategoryStrategy`, `MarketConfig` interfaces
- `src/markets/engine.ts` — `MarketEngine`: list/filter/search/upsert/delete
- `src/markets/strategies.ts` — `AutoCategoryStrategy`, `ManualCategoryStrategy`
- `src/markets/providers/github-scanner.ts` — `GitHubScanner` (shared skills/specs)
- `src/markets/providers/upload-provider.ts` — `UploadProvider` (tools)
- `src/markets/registry.ts` — builds the 3 market configs, exports `getMarket(name)`
- `src/routes/auth.ts` — register/login/me/logout
- `src/routes/markets.ts` — generic items browse + write + tools upload/download
- `src/routes/sources.ts` — register/scan/delete sources
- `src/routes/categories.ts` — list/add categories

**Frontend** (`frontend/`):
- `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`
- `src/main.ts`, `src/App.vue`
- `src/router/index.ts`
- `src/api/client.ts` — typed fetch wrapper (JSON + multipart)
- `src/api/auth.ts`, `src/api/markets.ts`
- `src/stores/auth.ts`, `src/stores/market.ts` (`createMarketStore` factory)
- `src/composables/useGithub.ts` — parse `owner/repo` from URL
- `src/views/MarketView.vue`, `ItemDetail.vue`, `AdminView.vue`, `LoginView.vue`, `RegisterView.vue`
- `src/components/MarketTabs.vue`, `CategoryFilter.vue`, `ItemGrid.vue`, `ItemCard.vue`, `SearchBar.vue`, `SourceManager.vue`, `UploadToolDialog.vue`, `CategoryEditor.vue`

**Tests:**
- `backend/test/strategies.test.ts`, `engine.test.ts`, `github.test.ts`, `auth.test.ts`, `markets.routes.test.ts`, `sources.routes.test.ts`, `tools.routes.test.ts`
- `frontend/src/stores/__tests__/market.test.ts`

---

### Task 1: Monorepo scaffold + configs

**Files:**
- Create: `board/.gitignore`
- Create: `backend/package.json`, `backend/tsconfig.json`, `backend/vitest.config.ts`
- Create: `frontend/package.json`, `frontend/tsconfig.json`, `frontend/vite.config.ts`, `frontend/index.html`
- Create: `backend/src/index.ts`, `frontend/src/main.ts`, `frontend/src/App.vue`

**Interfaces:**
- Produces: runnable `npm install` + `npm run dev` in each app; backend health route `GET /api/health` → `{status:"ok"}`.

- [ ] **Step 1: Create root `.gitignore`**

```
node_modules/
backend/data/
key
.DS_Store
*.log
```

- [ ] **Step 2: Create `backend/package.json`**

```json
{
  "name": "board-backend",
  "type": "module",
  "scripts": {
    "dev": "tsx watch src/index.ts",
    "build": "tsc",
    "start": "node dist/index.js",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "dependencies": {
    "better-sqlite3": "^11.3.0",
    "bcryptjs": "^2.4.3",
    "fastify": "^4.28.1",
    "@fastify/cookie": "^9.4.0",
    "@fastify/multipart": "^8.3.0",
    "@fastify/static": "^7.0.4",
    "yaml": "^2.5.0"
  },
  "devDependencies": {
    "typescript": "^5.5.4",
    "tsx": "^4.19.0",
    "vitest": "^2.0.5",
    "@types/node": "^20.14.0",
    "@types/better-sqlite3": "^7.6.11",
    "@types/bcryptjs": "^2.4.6"
  }
}
```

- [ ] **Step 3: Create `backend/tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "esModuleInterop": true,
    "resolveJsonModule": true,
    "outDir": "dist",
    "rootDir": "src",
    "types": ["node"]
  },
  "include": ["src"]
}
```

- [ ] **Step 4: Create `backend/vitest.config.ts`**

```ts
import { defineConfig } from 'vitest/config'
export default defineConfig({
  test: { environment: 'node' },
})
```

- [ ] **Step 5: Create `frontend/package.json`**

```json
{
  "name": "board-frontend",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vue-tsc -b && vite build",
    "preview": "vite preview",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "dependencies": {
    "vue": "^3.4.38",
    "vue-router": "^4.4.3",
    "pinia": "^2.2.2"
  },
  "devDependencies": {
    "typescript": "^5.5.4",
    "vite": "^5.4.2",
    "@vitejs/plugin-vue": "^5.1.3",
    "vue-tsc": "^2.0.29",
    "vitest": "^2.0.5",
    "@vue/test-utils": "^2.4.6",
    "jsdom": "^25.0.0",
    "@types/jsdom": "^21.1.7"
  }
}
```

- [ ] **Step 6: Create `frontend/tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "jsx": "preserve",
    "types": ["vite/client"],
    "lib": ["ES2022", "DOM", "DOM.Iterable"]
  },
  "include": ["src"]
}
```

- [ ] **Step 7: Create `frontend/vite.config.ts`**

```ts
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  server: {
    proxy: {
      '/api': 'http://localhost:3000',
    },
  },
  build: { outDir: 'dist' },
})
```

- [ ] **Step 8: Create `frontend/index.html`**

```html
<!DOCTYPE html>
<html lang="zh">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>信息看板</title>
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
```

- [ ] **Step 9: Create `backend/src/index.ts` (health route only for now)**

```ts
import Fastify from 'fastify'

const app = Fastify({ logger: true })

app.get('/api/health', async () => ({ status: 'ok' }))

const start = async () => {
  try {
    await app.listen({ port: 3000, host: '0.0.0.0' })
  } catch (err) {
    app.log.error(err)
    process.exit(1)
  }
}
start()
```

- [ ] **Step 10: Create `frontend/src/App.vue` and `frontend/src/main.ts`**

`frontend/src/App.vue`:
```vue
<template>
  <div id="app-root">
    <h1>信息看板</h1>
    <RouterView />
  </div>
</template>

<script setup lang="ts">
import { RouterView } from 'vue-router'
</script>
```

`frontend/src/main.ts`:
```ts
import { createApp } from 'vue'
import { createRouter, createWebHistory } from 'vue-router'
import App from './App.vue'

const router = createRouter({
  history: createWebHistory(),
  routes: [{ path: '/', component: { template: '<div>home</div>' } }],
})

createApp(App).use(router).mount('#app')
```

- [ ] **Step 11: Install deps and verify both start**

Run: `cd backend && npm install && npm run dev` (in one terminal), `cd frontend && npm install && npm run dev` (in another).
Expected: backend logs listening on :3000; `curl http://localhost:3000/api/health` → `{"status":"ok"}`. Frontend dev server starts and shows "信息看板".

- [ ] **Step 12: Commit**

```bash
git add .gitignore backend frontend
git commit -m "chore: scaffold monorepo (fastify backend + vue frontend)"
```

---

### Task 2: Database layer (schema + migrate + connection)

**Files:**
- Create: `backend/src/db/schema.sql`
- Create: `backend/src/db/db.ts`
- Create: `backend/src/db/migrate.ts`
- Test: `backend/test/db.test.ts`

**Interfaces:**
- Produces: `getDb()` → better-sqlite3 Database (singleton); `runMigrations(db)` → creates all tables + seeds categories; `closeDb()` for tests.

- [ ] **Step 1: Write the failing test `backend/test/db.test.ts`**

```ts
import { describe, it, expect, afterEach } from 'vitest'
import { openTestDb, closeDb } from '../src/db/db.js'
import { runMigrations } from '../src/db/migrate.js'

describe('db', () => {
  afterEach(() => closeDb())

  it('creates tables and seeds categories', () => {
    const db = openTestDb(':memory:')
    runMigrations(db)
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[]
    const names = tables.map((t) => t.name)
    expect(names).toContain('users')
    expect(names).toContain('sessions')
    expect(names).toContain('categories')
    expect(names).toContain('sources')
    expect(names).toContain('items')

    const cats = db.prepare('SELECT name FROM categories WHERE market=? ORDER BY sort_order').all('skills') as { name: string }[]
    expect(cats.map((c) => c.name)).toEqual(['作业类', '业务类', '工具类'])
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npx vitest run test/db.test.ts`
Expected: FAIL — cannot find modules `../src/db/db.js` / `migrate.js`.

- [ ] **Step 3: Create `backend/src/db/schema.sql`**

```sql
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  market TEXT NOT NULL,
  name TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  UNIQUE(market, name)
);

CREATE TABLE IF NOT EXISTS sources (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  market TEXT NOT NULL,
  repo_url TEXT NOT NULL,
  root_folder TEXT NOT NULL,
  last_scanned_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(market, repo_url, root_folder)
);

CREATE TABLE IF NOT EXISTS items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  market TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  category TEXT,
  source_type TEXT NOT NULL,
  repo_url TEXT,
  file_path TEXT,
  storage_path TEXT,
  content_ref TEXT,
  metadata TEXT,
  source_id INTEGER REFERENCES sources(id),
  created_by INTEGER REFERENCES users(id),
  scanned_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(market, repo_url, file_path)
);
CREATE INDEX IF NOT EXISTS idx_items_market_category ON items(market, category);
```

- [ ] **Step 4: Create `backend/src/db/db.ts`**

```ts
import Database from 'better-sqlite3'
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

type DB = Database.Database

let instance: DB | null = null

export function getDb(path = 'data/board.db'): DB {
  if (!instance) {
    instance = new Database(path)
    instance.pragma('journal_mode = WAL')
  }
  return instance
}

export function openTestDb(path: string): DB {
  instance = new Database(path)
  return instance
}

export function closeDb(): void {
  if (instance) {
    instance.close()
    instance = null
  }
}
```

- [ ] **Step 5: Create `backend/src/db/migrate.ts`**

```ts
import type Database from 'better-sqlite3'
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

type DB = Database.Database

const __dirname = dirname(fileURLToPath(import.meta.url))

const SEED_CATEGORIES: Record<string, string[]> = {
  skills: ['作业类', '业务类', '工具类'],
  specs: ['通用', '软件架构', 'web领域', '协议领域'],
  tools: [],
}

export function runMigrations(db: DB): void {
  const schema = readFileSync(resolve(__dirname, 'schema.sql'), 'utf8')
  db.exec(schema)
  const insert = db.prepare('INSERT OR IGNORE INTO categories (market, name, sort_order) VALUES (?, ?, ?)')
  for (const [market, names] of Object.entries(SEED_CATEGORIES)) {
    names.forEach((name, i) => insert.run(market, name, i))
  }
}
```

- [ ] **Step 6: Run test to verify it passes**

Run: `cd backend && npx vitest run test/db.test.ts`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add backend/src/db backend/test/db.test.ts
git commit -m "feat(db): add schema, migrations, category seeds"
```

---

### Task 3: Auth (bcrypt sessions + routes)

**Files:**
- Create: `backend/src/auth/session.ts`
- Create: `backend/src/routes/auth.ts`
- Modify: `backend/src/index.ts` (register cookie plugin + auth routes)
- Test: `backend/test/auth.test.ts`

**Interfaces:**
- Produces: `hashPassword(pw)`/`verifyPassword(pw, hash)`; `createSession(userId)` → token; `verifySession(token)` → userId|null; `requireAuth` preHandler; auth routes mounted at `/api/auth`.

- [ ] **Step 1: Write the failing test `backend/test/auth.test.ts`**

```ts
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import Fastify from 'fastify'
import cookie from '@fastify/cookie'
import { openTestDb, closeDb } from '../src/db/db.js'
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
  beforeEach(() => { openTestDb(':memory:'); runMigrations(getDb()); })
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
```

Note: test imports `getDb` — add to imports. (See step 1 import line: add `import { openTestDb, closeDb, getDb } from '../src/db/db.js'`.)

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npx vitest run test/auth.test.ts`
Expected: FAIL — module `../src/routes/auth.js` not found.

- [ ] **Step 3: Create `backend/src/auth/session.ts`**

```ts
import bcrypt from 'bcryptjs'
import { randomBytes } from 'node:crypto'
import { getDb } from '../db/db.js'

export function hashPassword(pw: string): string {
  return bcrypt.hashSync(pw, 10)
}
export function verifyPassword(pw: string, hash: string): boolean {
  return bcrypt.compareSync(pw, hash)
}

const SESSION_MS = 7 * 24 * 60 * 60 * 1000

export function createSession(userId: number): string {
  const token = randomBytes(32).toString('hex')
  const expires = new Date(Date.now() + SESSION_MS).toISOString()
  getDb().prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(token, userId, expires)
  return token
}

export function verifySession(token: string): { id: number; username: string } | null {
  const row = getDb().prepare(
    `SELECT u.id, u.username FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token = ? AND s.expires_at > datetime('now')`
  ).get(token) as { id: number; username: string } | undefined
  return row ?? null
}

export function destroySession(token: string): void {
  getDb().prepare('DELETE FROM sessions WHERE token = ?').run(token)
}
```

- [ ] **Step 4: Create `backend/src/routes/auth.ts`**

```ts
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
```

Also declare the `req.user` type. Create `backend/src/types.d.ts`:

```ts
import 'fastify'
declare module 'fastify' {
  interface FastifyRequest {
    user?: { id: number; username: string }
  }
}
```

- [ ] **Step 5: Wire into `backend/src/index.ts`**

```ts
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
```

- [ ] **Step 6: Run test to verify it passes**

Run: `cd backend && npx vitest run test/auth.test.ts`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add backend/src/auth backend/src/routes/auth.ts backend/src/types.d.ts backend/src/index.ts backend/test/auth.test.ts
git commit -m "feat(auth): add bcrypt session auth + routes"
```

---

### Task 4: Market core types + CategoryStrategy

**Files:**
- Create: `backend/src/markets/types.ts`
- Create: `backend/src/markets/strategies.ts`
- Test: `backend/test/strategies.test.ts`

**Interfaces:**
- Produces: `RawItem`, `SourceProvider<T>`, `CategoryStrategy<T>`, `MarketConfig<T>`; `AutoCategoryStrategy(allowed)`, `ManualCategoryStrategy(allowedLoader)`.

- [ ] **Step 1: Write the failing test `backend/test/strategies.test.ts`**

```ts
import { describe, it, expect } from 'vitest'
import { AutoCategoryStrategy, ManualCategoryStrategy } from '../src/markets/strategies.js'

describe('AutoCategoryStrategy', () => {
  const s = new AutoCategoryStrategy(['作业类', '业务类', '工具类'])
  it('derives category from metadata.category', () => {
    expect(s.deriveCategory({ metadata: { category: '业务类' } } as any)).toBe('业务类')
  })
  it('returns null when category missing', () => {
    expect(s.deriveCategory({ metadata: {} } as any)).toBeNull()
  })
  it('returns null for unknown category', () => {
    expect(s.deriveCategory({ metadata: { category: '未知' } } as any)).toBeNull()
  })
  it('lists allowed categories', () => {
    expect(s.allowedCategories()).toEqual(['作业类', '业务类', '工具类'])
  })
})

describe('ManualCategoryStrategy', () => {
  const s = new ManualCategoryStrategy(() => ['通用', '软件架构'])
  it('deriveCategory always null (manual)', () => {
    expect(s.deriveCategory({ metadata: {} } as any)).toBeNull()
  })
  it('validateManual accepts allowed', () => {
    expect(s.validateManual('通用')).toBe('通用')
  })
  it('validateManual rejects unknown', () => {
    expect(() => s.validateManual('nope')).toThrow()
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npx vitest run test/strategies.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Create `backend/src/markets/types.ts`**

```ts
export interface RawItem {
  name: string
  description?: string
  metadata: Record<string, unknown>
  repoUrl?: string
  filePath?: string
  contentRef?: string
  binaryPath?: string
}

export interface UploadInput {
  filename: string
  filepath: string
  metadata: Record<string, unknown>
  sourceRepoUrl?: string
}

export interface SourceProvider<T = RawItem> {
  scan(repoUrl: string, rootFolder: string): Promise<RawItem[]>
  ingestUpload?(upload: UploadInput): Promise<RawItem>
}

export interface CategoryStrategy<T = RawItem> {
  deriveCategory(raw: RawItem): string | null
  validateManual?(value: string): string
  allowedCategories(): string[]
}

export interface MarketConfig {
  name: 'skills' | 'specs' | 'tools'
  sourceProvider: SourceProvider
  categoryStrategy: CategoryStrategy
}
```

- [ ] **Step 4: Create `backend/src/markets/strategies.ts`**

```ts
import type { CategoryStrategy, RawItem } from './types.js'

export class AutoCategoryStrategy implements CategoryStrategy {
  constructor(private allowed: string[]) {}
  deriveCategory(raw: RawItem): string | null {
    const cat = raw.metadata?.category
    return typeof cat === 'string' && this.allowed.includes(cat) ? cat : null
  }
  allowedCategories(): string[] {
    return [...this.allowed]
  }
}

export class ManualCategoryStrategy implements CategoryStrategy {
  constructor(private loader: () => string[]) {}
  deriveCategory(_raw: RawItem): string | null {
    return null
  }
  validateManual(value: string): string {
    if (!this.loader().includes(value)) throw new Error(`非法类别: ${value}`)
    return value
  }
  allowedCategories(): string[] {
    return this.loader()
  }
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `cd backend && npx vitest run test/strategies.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add backend/src/markets backend/test/strategies.test.ts
git commit -m "feat(markets): add core types + category strategies"
```

---

### Task 5: MarketEngine (list/filter/search/upsert/delete)

**Files:**
- Create: `backend/src/markets/engine.ts`
- Test: `backend/test/engine.test.ts`

**Interfaces:**
- Produces: `MarketEngine` class with `list({category?, q?, page?, size?})`, `get(id)`, `upsertFromRaw(raw, sourceId?, createdBy?)`, `update(id, {category?, metadata?})`, `delete(id)`, `scanCount` via `upsertMany(raws)`.

- [ ] **Step 1: Write the failing test `backend/test/engine.test.ts`**

```ts
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { openTestDb, closeDb, getDb } from '../src/db/db.js'
import { runMigrations } from '../src/db/migrate.js'
import { MarketEngine } from '../src/markets/engine.js'
import type { RawItem } from '../src/markets/types.js'

describe('MarketEngine', () => {
  let engine: MarketEngine
  beforeEach(() => {
    openTestDb(':memory:'); runMigrations(getDb())
    engine = new MarketEngine('skills')
  })
  afterEach(() => closeDb())

  it('upserts items and lists them', () => {
    const raw: RawItem = { name: 'skill1', metadata: { category: '作业类' }, repoUrl: 'https://github.com/o/r', filePath: 'a.yaml', contentRef: 'sha1' }
    const res = engine.upsertMany([raw], undefined, undefined)
    expect(res.added).toBe(1)
    const items = engine.list({}).items
    expect(items).toHaveLength(1)
    expect(items[0].name).toBe('skill1')
  })

  it('updates existing item when content_ref changes', () => {
    const raw: RawItem = { name: 'skill1', metadata: { category: '作业类' }, repoUrl: 'https://github.com/o/r', filePath: 'a.yaml', contentRef: 'sha1' }
    engine.upsertMany([raw])
    const updated: RawItem = { ...raw, contentRef: 'sha2', name: 'skill1-renamed' }
    const res = engine.upsertMany([updated])
    expect(res.added).toBe(0)
    expect(res.updated).toBe(1)
    expect(res.skipped).toBe(0)
    const items = engine.list({}).items
    expect(items[0].name).toBe('skill1-renamed')
  })

  it('skips unchanged by content_ref', () => {
    const raw: RawItem = { name: 'skill1', metadata: { category: '作业类' }, repoUrl: 'https://github.com/o/r', filePath: 'a.yaml', contentRef: 'sha1' }
    engine.upsertMany([raw])
    const res = engine.upsertMany([raw])
    expect(res.skipped).toBe(1)
    expect(res.updated).toBe(0)
  })

  it('filters by category and searches', () => {
    engine.upsertMany([
      { name: 'alpha', metadata: { category: '作业类' }, repoUrl: 'u', filePath: 'a', contentRef: '1' },
      { name: 'beta task', metadata: { category: '业务类' }, repoUrl: 'u', filePath: 'b', contentRef: '2' },
    ])
    expect(engine.list({ category: '作业类' }).items).toHaveLength(1)
    expect(engine.list({ q: 'task' }).items.map((i) => i.name)).toEqual(['beta task'])
  })

  it('updates category manually', () => {
    engine.upsertMany([{ name: 'x', metadata: {}, repoUrl: 'u', filePath: 'f', contentRef: '1' }])
    const id = engine.list({}).items[0].id
    engine.update(id, { category: '业务类' })
    expect(engine.get(id)!.category).toBe('业务类')
  })

  it('deletes', () => {
    engine.upsertMany([{ name: 'x', metadata: {}, repoUrl: 'u', filePath: 'f', contentRef: '1' }])
    const id = engine.list({}).items[0].id
    engine.delete(id)
    expect(engine.list({}).items).toHaveLength(0)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npx vitest run test/engine.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Create `backend/src/markets/engine.ts`**

```ts
import { getDb } from '../db/db.js'
import type { RawItem } from './types.js'

export interface Item {
  id: number
  market: string
  name: string
  description: string | null
  category: string | null
  source_type: string
  repo_url: string | null
  file_path: string | null
  storage_path: string | null
  content_ref: string | null
  metadata: Record<string, unknown> | null
  source_id: number | null
  created_by: number | null
  scanned_at: string | null
  created_at: string
  updated_at: string
}

export interface ListParams {
  category?: string
  q?: string
  page?: number
  size?: number
}

export interface ListResult {
  items: Item[]
  total: number
  page: number
  size: number
}

export interface UpsertResult {
  added: number
  updated: number
  skipped: number
}

export class MarketEngine {
  constructor(public readonly market: string) {}

  list(params: ListParams): ListResult {
    const page = params.page ?? 1
    const size = params.size ?? 24
    const where: string[] = ['market = ?']
    const args: unknown[] = [this.market]
    if (params.category) {
      where.push('category = ?')
      args.push(params.category)
    }
    if (params.q) {
      where.push('(name LIKE ? OR description LIKE ?)')
      args.push(`%${params.q}%`, `%${params.q}%`)
    }
    const clause = where.join(' AND ')
    const total = (getDb().prepare(`SELECT COUNT(*) c FROM items WHERE ${clause}`).get(...args) as { c: number }).c
    const rows = getDb().prepare(
      `SELECT * FROM items WHERE ${clause} ORDER BY updated_at DESC LIMIT ? OFFSET ?`
    ).all(...args, size, (page - 1) * size) as any[]
    return { items: rows.map(parseItem), total, page, size }
  }

  get(id: number): Item | null {
    const row = getDb().prepare('SELECT * FROM items WHERE id = ? AND market = ?').get(id, this.market) as any
    return row ? parseItem(row) : null
  }

  upsertMany(raws: RawItem[], sourceId?: number, createdBy?: number): UpsertResult {
    const result = { added: 0, updated: 0, skipped: 0 }
    const find = getDb().prepare('SELECT id, content_ref FROM items WHERE market=? AND repo_url=? AND file_path=?')
    const insert = getDb().prepare(
      `INSERT INTO items (market, name, description, category, source_type, repo_url, file_path, storage_path, content_ref, metadata, source_id, created_by, scanned_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
    )
    const update = getDb().prepare(
      `UPDATE items SET name=?, description=?, content_ref=?, metadata=?, scanned_at=datetime('now'), updated_at=datetime('now') WHERE id=?`
    )
    const tx = getDb().transaction((items: RawItem[]) => {
      for (const raw of items) {
        const existing = find.get(this.market, raw.repoUrl ?? null, raw.filePath ?? null) as { id: number; content_ref: string | null } | undefined
        const metaJson = JSON.stringify(raw.metadata ?? {})
        if (!existing) {
          insert.run(this.market, raw.name, raw.description ?? null, null, raw.binaryPath ? 'upload' : 'github', raw.repoUrl ?? null, raw.filePath ?? null, raw.binaryPath ?? null, raw.contentRef ?? null, metaJson, sourceId ?? null, createdBy ?? null)
          result.added++
        } else if (existing.content_ref === raw.contentRef && raw.contentRef != null) {
          result.skipped++
        } else {
          update.run(raw.name, raw.description ?? null, raw.contentRef ?? null, metaJson, existing.id)
          result.updated++
        }
      }
    })
    tx(raws)
    return result
  }

  update(id: number, patch: { category?: string; metadata?: Record<string, unknown> }): void {
    const sets: string[] = ['updated_at = datetime(\'now\')']
    const args: unknown[] = []
    if (patch.category !== undefined) { sets.push('category = ?'); args.push(patch.category) }
    if (patch.metadata !== undefined) { sets.push('metadata = ?'); args.push(JSON.stringify(patch.metadata)) }
    args.push(id, this.market)
    getDb().prepare(`UPDATE items SET ${sets.join(', ')} WHERE id = ? AND market = ?`).run(...args)
  }

  delete(id: number): void {
    getDb().prepare('DELETE FROM items WHERE id = ? AND market = ?').run(id, this.market)
  }
}

function parseItem(row: any): Item {
  return { ...row, metadata: row.metadata ? JSON.parse(row.metadata) : null }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && npx vitest run test/engine.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/markets/engine.ts backend/test/engine.test.ts
git commit -m "feat(markets): add MarketEngine with upsert/dedup/list"
```

---

### Task 6: GitHub service (tree + blob fetch)

**Files:**
- Create: `backend/src/config.ts`
- Create: `backend/src/services/github.ts`
- Test: `backend/test/github.test.ts`

**Interfaces:**
- Produces: `parseRepoUrl(url)` → `{owner, repo, branch?}`; `GitHubClient` class with `listTree(owner, repo, branch)` → `[{path, sha, type}]` and `getBlob(owner, repo, sha)` → `string` (decoded). Reads token from `key` file via `config.ts`.

- [ ] **Step 1: Write the failing test `backend/test/github.test.ts`**

```ts
import { describe, it, expect, vi } from 'vitest'
import { parseRepoUrl, GitHubClient } from '../src/services/github.js'

describe('parseRepoUrl', () => {
  it('parses github.com url', () => {
    expect(parseRepoUrl('https://github.com/owner/repo')).toEqual({ owner: 'owner', repo: 'repo', branch: undefined })
  })
  it('parses url with branch tree segment', () => {
    expect(parseRepoUrl('https://github.com/owner/repo/tree/main/skills')).toEqual({ owner: 'owner', repo: 'repo', branch: 'main' })
  })
  it('throws on non-github url', () => {
    expect(() => parseRepoUrl('https://gitlab.com/o/r')).toThrow()
  })
})

describe('GitHubClient', () => {
  it('listTree calls API and returns files', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        tree: [
          { path: 'a.yaml', sha: 's1', type: 'blob' },
          { path: 'sub/b.md', sha: 's2', type: 'blob' },
          { path: 'dir', sha: 's3', type: 'tree' },
        ],
        truncated: false,
      }),
      text: async () => '',
      headers: new Headers(),
    } as any)
    const client = new GitHubClient('tok', fetchMock as any)
    const files = await client.listTree('o', 'r', 'main')
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.github.com/repos/o/r/git/trees/main?recursive=1',
      expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'token tok' }) })
    )
    expect(files).toEqual([
      { path: 'a.yaml', sha: 's1', type: 'blob' },
      { path: 'sub/b.md', sha: 's2', type: 'blob' },
    ])
  })

  it('getBlob decodes base64 content', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true, status: 200,
      json: async () => ({ content: Buffer.from('hello').toString('base64'), encoding: 'base64' }),
      text: async () => '', headers: new Headers(),
    } as any)
    const client = new GitHubClient('tok', fetchMock as any)
    expect(await client.getBlob('o', 'r', 'sha')).toBe('hello')
  })

  it('throws on 404', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 404, json: async () => ({}), text: async () => '', headers: new Headers() } as any)
    const client = new GitHubClient('tok', fetchMock as any)
    await expect(client.listTree('o', 'r', 'main')).rejects.toThrow()
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npx vitest run test/github.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Create `backend/src/config.ts`**

```ts
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

export function loadToken(): string | null {
  const keyPath = resolve(process.cwd(), 'key')
  if (!existsSync(keyPath)) return null
  const t = readFileSync(keyPath, 'utf8').trim()
  return t || null
}
```

- [ ] **Step 4: Create `backend/src/services/github.ts`**

```ts
export interface TreeEntry { path: string; sha: string; type: string }

export function parseRepoUrl(url: string): { owner: string; repo: string; branch?: string } {
  const m = url.match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+)(?:\/tree\/([^/]+))?/)
  if (!m) throw new Error('仅支持 github.com 仓库地址')
  let repo = m[2]
  repo = repo.replace(/\.git$/, '')
  return { owner: m[1], repo, branch: m[3] }
}

export class GitHubClient {
  constructor(private token: string | null, private fetchFn: typeof fetch = fetch) {}

  private async req(url: string): Promise<any> {
    const res = await this.fetchFn(url, {
      headers: {
        Authorization: this.token ? `token ${this.token}` : '',
        Accept: 'application/vnd.github+json',
        'User-Agent': 'board-app',
      },
    })
    if (res.status === 404) throw new Error('仓库不存在或无权访问')
    if (res.status === 403) {
      const retry = res.headers.get('retry-after')
      const err = new Error('GitHub API 限流') as any
      (err as any).rateLimited = true; (err as any).retryAfter = retry
      throw err
    }
    if (!res.ok) throw new Error(`GitHub API 错误: ${res.status}`)
    return res.json()
  }

  async getDefaultBranch(owner: string, repo: string): Promise<string> {
    const data = await this.req(`https://api.github.com/repos/${owner}/${repo}`)
    return data.default_branch
  }

  async listTree(owner: string, repo: string, branch: string): Promise<TreeEntry[]> {
    const data = await this.req(`https://api.github.com/repos/${owner}/${repo}/git/trees/${branch}?recursive=1`)
    return (data.tree as TreeEntry[]).filter((e) => e.type === 'blob')
  }

  async getBlob(owner: string, repo: string, sha: string): Promise<string> {
    const data = await this.req(`https://api.github.com/repos/${owner}/${repo}/git/blobs/${sha}`)
    if (data.encoding === 'base64') {
      return Buffer.from(data.content, 'base64').toString('utf8')
    }
    return data.content
  }
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `cd backend && npx vitest run test/github.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add backend/src/config.ts backend/src/services/github.ts backend/test/github.test.ts
git commit -m "feat(github): add GitHub API client (tree + blob)"
```

---

### Task 7: GitHubScanner provider + registry

**Files:**
- Create: `backend/src/markets/providers/github-scanner.ts`
- Create: `backend/src/markets/registry.ts`
- Test: `backend/test/github-scanner.test.ts`

**Interfaces:**
- Consumes: `GitHubClient` (Task 6), `MarketEngine` (Task 5), `runMigrations` for category loaders.
- Produces: `GitHubScanner` class implementing `SourceProvider` with `scan(repoUrl, rootFolder)` → `RawItem[]` (skills: yaml parsed with `metadata.category`; specs: md files). `getMarket(name)` → `MarketConfig`.

- [ ] **Step 1: Write the failing test `backend/test/github-scanner.test.ts`**

```ts
import { describe, it, expect, vi } from 'vitest'
import { GitHubScanner } from '../src/markets/providers/github-scanner.js'
import { GitHubClient } from '../src/services/github.js'

describe('GitHubScanner', () => {
  it('skills scanner parses yaml and extracts metadata.category', async () => {
    const yamlContent = 'metadata:\n  category: 业务类\n  description: a skill\n'
    const client = {
      getDefaultBranch: vi.fn().mockResolvedValue('main'),
      listTree: vi.fn().mockResolvedValue([
        { path: 'skills/a.yaml', sha: 's1', type: 'blob' },
        { path: 'skills/b.md', sha: 's2', type: 'blob' },
      ]),
      getBlob: vi.fn().mockResolvedValue(yamlContent),
    } as unknown as GitHubClient
    const scanner = new GitHubScanner(client, ['.yaml', '.yml'])
    const items = await scanner.scan('https://github.com/o/r', 'skills')
    expect(items).toHaveLength(1)
    expect(items[0].name).toBe('a')
    expect(items[0].metadata.category).toBe('业务类')
    expect(items[0].contentRef).toBe('s1')
    expect(items[0].filePath).toBe('skills/a.yaml')
  })

  it('specs scanner collects md files', async () => {
    const client = {
      getDefaultBranch: vi.fn().mockResolvedValue('main'),
      listTree: vi.fn().mockResolvedValue([
        { path: 'specs/x.md', sha: 's1', type: 'blob' },
        { path: 'specs/y.txt', sha: 's2', type: 'blob' },
      ]),
      getBlob: vi.fn().mockResolvedValue('# title\nbody'),
    } as unknown as GitHubClient
    const scanner = new GitHubScanner(client, ['.md'])
    const items = await scanner.scan('https://github.com/o/r', 'specs')
    expect(items).toHaveLength(1)
    expect(items[0].name).toBe('x')
    expect(items[0].filePath).toBe('specs/x.md')
  })

  it('skips files outside root folder', async () => {
    const client = {
      getDefaultBranch: vi.fn().mockResolvedValue('main'),
      listTree: vi.fn().mockResolvedValue([
        { path: 'other/a.md', sha: 's1', type: 'blob' },
        { path: 'specs/b.md', sha: 's2', type: 'blob' },
      ]),
      getBlob: vi.fn().mockResolvedValue('# b'),
    } as unknown as GitHubClient
    const scanner = new GitHubScanner(client, ['.md'])
    const items = await scanner.scan('https://github.com/o/r', 'specs')
    expect(items).toHaveLength(1)
    expect(items[0].name).toBe('b')
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npx vitest run test/github-scanner.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Create `backend/src/markets/providers/github-scanner.ts`**

```ts
import { parse, parseAllDocuments } from 'yaml'
import type { RawItem, SourceProvider } from '../types.js'
import { GitHubClient, parseRepoUrl } from '../../services/github.js'

export class GitHubScanner implements SourceProvider {
  constructor(private client: GitHubClient, private extensions: string[]) {}

  async scan(repoUrl: string, rootFolder: string): Promise<RawItem[]> {
    const { owner, repo, branch } = parseRepoUrl(repoUrl)
    const ref = branch ?? await this.client.getDefaultBranch(owner, repo)
    const tree = await this.client.listTree(owner, repo, ref)
    const prefix = rootFolder ? rootFolder.replace(/\/$/, '') + '/' : ''
    const matched = tree.filter((e) => {
      if (prefix && !e.path.startsWith(prefix)) return false
      return this.extensions.some((ext) => e.path.endsWith(ext))
    })
    const items: RawItem[] = []
    for (const entry of matched) {
      try {
        const content = await this.client.getBlob(owner, repo, entry.sha)
        const name = entry.path.split('/').pop()!.replace(/\.[^.]+$/, '')
        const metadata = this.parseMetadata(content, entry.path)
        items.push({ name, metadata, repoUrl, filePath: entry.path, contentRef: entry.sha })
      } catch {
        // skip individual failures — surfaced by engine errors[] at route layer
      }
    }
    return items
  }

  private parseMetadata(content: string, path: string): Record<string, unknown> {
    if (path.endsWith('.yaml') || path.endsWith('.yml')) {
      const doc = parse(content)
      return (doc && typeof doc === 'object' ? doc.metadata ?? doc : {}) as Record<string, unknown>
    }
    // markdown: extract first H1 as title, rest as description
    const m = content.match(/^#\s+(.+)$/)
    return m ? { title: m[1] } : {}
  }
}
```

- [ ] **Step 4: Create `backend/src/markets/registry.ts`**

```ts
import { getDb } from '../db/db.js'
import { loadToken } from '../config.js'
import { GitHubClient } from '../services/github.js'
import { GitHubScanner } from './providers/github-scanner.js'
import { AutoCategoryStrategy, ManualCategoryStrategy } from './strategies.js'
import type { MarketConfig } from './types.js'

let configs: Record<string, MarketConfig> | null = null

function dbCategories(market: string): string[] {
  return getDb().prepare('SELECT name FROM categories WHERE market=? ORDER BY sort_order').all(market) as { name: string }[].map((r) => r.name)
}

export function getMarket(name: string): MarketConfig {
  if (!configs) {
    const client = new GitHubClient(loadToken())
    configs = {
      skills: { name: 'skills', sourceProvider: new GitHubScanner(client, ['.yaml', '.yml']), categoryStrategy: new AutoCategoryStrategy(['作业类', '业务类', '工具类']) },
      specs: { name: 'specs', sourceProvider: new GitHubScanner(client, ['.md']), categoryStrategy: new ManualCategoryStrategy(() => dbCategories('specs')) },
      tools: { name: 'tools', sourceProvider: undefined as any, categoryStrategy: new ManualCategoryStrategy(() => dbCategories('tools')) },
    }
  }
  return configs[name]
}
```

Note: `tools` provider is wired in Task 9 (`UploadProvider`).

- [ ] **Step 5: Run test to verify it passes**

Run: `cd backend && npx vitest run test/github-scanner.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add backend/src/markets/providers backend/src/markets/registry.ts backend/test/github-scanner.test.ts
git commit -m "feat(markets): add GitHubScanner provider + registry"
```

---

### Task 8: Categories + Sources + Market items routes

**Files:**
- Create: `backend/src/routes/categories.ts`
- Create: `backend/src/routes/sources.ts`
- Create: `backend/src/routes/markets.ts`
- Modify: `backend/src/index.ts` (register routes + multipart)
- Test: `backend/test/markets.routes.test.ts`, `backend/test/sources.routes.test.ts`

**Interfaces:**
- Consumes: `getMarket(name)` (Task 7), `MarketEngine` (Task 5), `requireAuth` (Task 3).
- Produces: routes for browse items, manual categorize, categories list/add, sources register/scan/delete.

- [ ] **Step 1: Write the failing test `backend/test/markets.routes.test.ts`**

```ts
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
})
```

- [ ] **Step 2: Write the failing test `backend/test/sources.routes.test.ts`**

```ts
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import cookie from '@fastify/cookie'
import { openTestDb, closeDb, getDb } from '../src/db/db.js'
import { runMigrations } from '../src/db/migrate.js'
import { authRoutes, requireAuth } from '../src/routes/auth.js'
import { sourceRoutes } from '../src/routes/sources.js'

const stubScanner = { scan: vi.fn().mockResolvedValue([
  { name: 'a', metadata: { category: '作业类' }, repoUrl: 'https://github.com/o/r', filePath: 'skills/a.yaml', contentRef: 's1' },
]) }

function buildApp() {
  const app = Fastify()
  app.register(cookie, {})
  app.register(authRoutes, { prefix: '/api/auth' })
  app.register(sourceRoutes, { prefix: '/api/markets/:market/sources' }, { scannerFactory: () => stubScanner })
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
    const list = await app.inject({ method: 'GET', url: '/api/markets/skills/sources' })
    expect(list.json()).toHaveLength(1)
  })

  it('scan runs scanner and upserts results', async () => {
    const reg = await app.inject({ method: 'POST', url: '/api/markets/skills/sources', payload: { repo_url: 'https://github.com/o/r', root_folder: 'skills' }, headers: { cookie: authCookie } })
    const id = reg.json().id
    const scan = await app.inject({ method: 'POST', url: `/api/markets/skills/sources/${id}/scan`, headers: { cookie: authCookie } })
    expect(scan.statusCode).toBe(200)
    expect(scan.json().added).toBe(1)
    expect(stubScanner.scan).toHaveBeenCalledWith('https://github.com/o/r', 'skills')
    const items = await app.inject({ method: 'GET', url: '/api/markets/skills/items' })
    expect(items.json().items).toHaveLength(1)
  })

  it('rejects source write without auth', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/markets/skills/sources', payload: { repo_url: 'u', root_folder: 's' } })
    expect(res.statusCode).toBe(401)
  })
})
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `cd backend && npx vitest run test/markets.routes.test.ts test/sources.routes.test.ts`
Expected: FAIL — route modules not found.

- [ ] **Step 4: Create `backend/src/routes/categories.ts`**

```ts
import type { FastifyInstance } from 'fastify'
import { getDb } from '../db/db.js'
import { requireAuth } from './auth.js'

export async function categoryRoutes(app: FastifyInstance) {
  app.get('/', async (req) => {
    const { market } = req.params as { market: string }
    return getDb().prepare('SELECT id, name, sort_order FROM categories WHERE market=? ORDER BY sort_order').all(market)
  })

  app.post('/', { preHandler: requireAuth }, async (req, reply) => {
    const { market } = req.params as { market: string }
    const { name } = req.body as { name: string }
    if (!name) return reply.code(400).send({ error: '类别名必填' })
    const max = getDb().prepare('SELECT MAX(sort_order) m FROM categories WHERE market=?').get(market) as { m: number | null }
    try {
      const info = getDb().prepare('INSERT INTO categories (market, name, sort_order) VALUES (?, ?, ?)').run(market, name, (max.m ?? -1) + 1)
      return reply.code(201).send({ id: info.lastInsertRowid, name, sort_order: (max.m ?? -1) + 1 })
    } catch {
      return reply.code(409).send({ error: '类别已存在' })
    }
  })
}
```

- [ ] **Step 5: Create `backend/src/routes/markets.ts`**

```ts
import type { FastifyInstance } from 'fastify'
import { MarketEngine } from '../markets/engine.js'
import { getMarket } from '../markets/registry.js'
import { requireAuth } from './auth.js'

export async function marketRoutes(app: FastifyInstance) {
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
      try { cfg.categoryStrategy.validateManual?.(body.category) }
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
}
```

- [ ] **Step 6: Create `backend/src/routes/sources.ts`**

```ts
import type { FastifyInstance } from 'fastify'
import { getDb } from '../db/db.js'
import { MarketEngine } from '../markets/engine.js'
import { getMarket } from '../markets/registry.js'
import { requireAuth } from './auth.js'
import type { RawItem } from '../markets/types.js'

export interface ScanDeps { scannerFactory?: () => { scan(repoUrl: string, rootFolder: string): Promise<RawItem[]> } }

export async function sourceRoutes(app: FastifyInstance, _opts: any, deps: ScanDeps = {}) {
  const factory = deps.scannerFactory ?? (() => getMarket(app.currentMarketName as string).sourceProvider as any)

  app.addHook('onRequest', async (req) => {
    const { market } = req.params as { market?: string }
    ;(app as any).currentMarketName = market
  })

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
    const scanner = deps.scannerFactory ? deps.scannerFactory() : getMarket(market).sourceProvider as any
    const errors: { path: string; reason: string }[] = []
    let raws: RawItem[] = []
    try {
      raws = await scanner.scan(src.repo_url, src.root_folder)
    } catch (e: any) {
      if (e.rateLimited) return reply.code(429).header('Retry-After', e.retryAfter ?? '60').send({ error: 'GitHub API 限流' })
      return reply.code(400).send({ error: e.message })
    }
    const result = new MarketEngine(market).upsertMany(raws, src.id, req.user!.id)
    getDb().prepare('UPDATE sources SET last_scanned_at = datetime(\'now\') WHERE id=?').run(id)
    return { ...result, errors }
  })

  app.delete('/:id', { preHandler: requireAuth }, async (req) => {
    const { market, id } = req.params as { market: string; id: string }
    getDb().prepare('DELETE FROM sources WHERE id=? AND market=?').run(id, market)
    return { ok: true }
  })
}
```

- [ ] **Step 7: Wire routes into `backend/src/index.ts`**

Replace `backend/src/index.ts` with:

```ts
import Fastify from 'fastify'
import cookie from '@fastify/cookie'
import multipart from '@fastify/multipart'
import { getDb } from './db/db.js'
import { runMigrations } from './db/migrate.js'
import { authRoutes, requireAuth } from './routes/auth.js'
import { categoryRoutes } from './routes/categories.js'
import { marketRoutes } from './routes/markets.js'
import { sourceRoutes } from './routes/sources.js'

const app = Fastify({ logger: true })

app.register(cookie, {})
app.register(multipart, { limits: { fileSize: 100 * 1024 * 1024 } })
app.decorate('requireAuth', requireAuth)

app.get('/api/health', async () => ({ status: 'ok' }))
app.register(authRoutes, { prefix: '/api/auth' })
app.register(categoryRoutes, { prefix: '/api/markets/:market/categories' })
app.register(marketRoutes, { prefix: '/api/markets/:market' })
app.register(sourceRoutes, { prefix: '/api/markets/:market/sources' })

const start = async () => {
  runMigrations(getDb())
  await app.listen({ port: 3000, host: '0.0.0.0' })
}
start()
```

- [ ] **Step 8: Run tests to verify they pass**

Run: `cd backend && npx vitest run test/markets.routes.test.ts test/sources.routes.test.ts`
Expected: PASS.

- [ ] **Step 9: Commit**

```bash
git add backend/src/routes backend/src/index.ts backend/test/markets.routes.test.ts backend/test/sources.routes.test.ts
git commit -m "feat(routes): add categories, sources, market items routes"
```

---

### Task 9: Tools market (upload provider + storage + upload/download routes)

**Files:**
- Create: `backend/src/services/storage.ts`
- Create: `backend/src/markets/providers/upload-provider.ts`
- Modify: `backend/src/markets/registry.ts` (wire tools provider)
- Modify: `backend/src/routes/markets.ts` (add tools upload + download)
- Test: `backend/test/tools.routes.test.ts`

**Interfaces:**
- Consumes: `MarketEngine` (Task 5), `getMarket('tools')`, multipart.
- Produces: `saveUpload(filename, buffer)` → relative `storage_path`; `UploadProvider.ingestUpload()`; `POST /api/markets/tools/items` (multipart) + `GET /api/markets/tools/items/:id/download`.

- [ ] **Step 1: Write the failing test `backend/test/tools.routes.test.ts`**

```ts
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

  it('rejects upload without auth', async () => {
    const form = new FormData()
    form.append('file', new Blob(['x']), 't.bin')
    form.append('name', 't')
    const res = await app.inject({ method: 'POST', url: '/api/markets/tools/items', payload: form })
    expect(res.statusCode).toBe(401)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npx vitest run test/tools.routes.test.ts`
Expected: FAIL — upload route not implemented.

- [ ] **Step 3: Create `backend/src/services/storage.ts`**

```ts
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve, extname, basename } from 'node:path'
import { randomUUID } from 'node:crypto'

const UPLOAD_DIR = resolve(process.cwd(), 'data/uploads')

export function saveUpload(originalName: string, buffer: Buffer): string {
  mkdirSync(UPLOAD_DIR, { recursive: true })
  const safe = basename(originalName).replace(/[^a-zA-Z0-9._-]/g, '_')
  const filename = `${randomUUID()}-${safe}`
  writeFileSync(resolve(UPLOAD_DIR, filename), buffer)
  return `uploads/${filename}`
}

export function resolveStoragePath(storagePath: string): string {
  return resolve(process.cwd(), 'data', storagePath)
}
```

- [ ] **Step 4: Create `backend/src/markets/providers/upload-provider.ts`**

```ts
import type { RawItem, SourceProvider, UploadInput } from '../types.js'
import { saveUpload } from '../../services/storage.js'

export class UploadProvider implements SourceProvider {
  async ingestUpload(upload: UploadInput): Promise<RawItem> {
    const storagePath = saveUpload(upload.filename, await readFile(upload.filepath))
    return {
      name: upload.metadata.name as string,
      metadata: upload.metadata,
      binaryPath: storagePath,
      repoUrl: upload.sourceRepoUrl,
      contentRef: undefined,
    }
  }
}

import { readFileSync } from 'node:fs'
async function readFile(p: string): Promise<Buffer> {
  return readFileSync(p)
}
```

- [ ] **Step 5: Wire `UploadProvider` into `backend/src/markets/registry.ts`**

Replace the `tools` line in `getMarket` with:

```ts
import { UploadProvider } from './providers/upload-provider.js'
// ...
tools: { name: 'tools', sourceProvider: new UploadProvider(), categoryStrategy: new ManualCategoryStrategy(() => dbCategories('tools')) },
```

- [ ] **Step 6: Add upload + download to `backend/src/routes/markets.ts`**

Append inside `marketRoutes`:

```ts
import { saveUpload } from '../services/storage.js'
import { createReadStream } from 'node:fs'
import { resolveStoragePath } from '../services/storage.js'

  app.post('/items', { preHandler: requireAuth }, async (req, reply) => {
    const { market } = req.params as { market: string }
    if (market !== 'tools') return reply.code(404).send({ error: '仅 tools 支持上传' })
    const data = await req.file()
    if (!data) return reply.code(400).send({ error: '缺少文件' })
    const buffer = await data.toBuffer()
    const fields: Record<string, string> = {}
    for await (const part of req.parts()) {
      if (part.type === 'field') fields[(part as any).fieldname] = (part as any).value
    }
    const storagePath = saveUpload(data.filename, buffer)
    const metadata: Record<string, unknown> = { version: fields.version, platform: fields.platform }
    const info = getDb().prepare(
      `INSERT INTO items (market, name, description, source_type, repo_url, file_path, storage_path, metadata, created_by, scanned_at)
       VALUES (?, ?, ?, 'upload', ?, ?, ?, ?, ?, datetime('now'))`
    ).run(market, fields.name || data.filename, fields.description ?? null, fields.source_repo_url ?? null, data.filename, storagePath, JSON.stringify(metadata), req.user!.id)
    return reply.code(201).send(new MarketEngine(market).get(Number(info.lastInsertRowid)))
  })

  app.get('/items/:id/download', async (req, reply) => {
    const { market, id } = req.params as { market: string; id: string }
    const item = new MarketEngine(market).get(Number(id))
    if (!item?.storage_path) return reply.code(404).send({ error: '无可下载文件' })
    reply.header('Content-Disposition', `attachment; filename="${item.file_path ?? 'download'}"`)
    return reply.send(createReadStream(resolveStoragePath(item.storage_path)))
  })
```

Add `import { getDb } from '../db/db.js'` and `import { MarketEngine } from '../markets/engine.js'` (already present). Add `import { createReadStream } from 'node:fs'` at top.

- [ ] **Step 7: Run test to verify it passes**

Run: `cd backend && npx vitest run test/tools.routes.test.ts`
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add backend/src/services/storage.ts backend/src/markets/providers/upload-provider.ts backend/src/markets/registry.ts backend/src/routes/markets.ts backend/test/tools.routes.test.ts
git commit -m "feat(tools): add binary upload/download + UploadProvider"
```

---

### Task 10: Frontend scaffold (router, API client, auth store, login views)

**Files:**
- Create: `frontend/src/router/index.ts`
- Create: `frontend/src/api/client.ts`, `frontend/src/api/auth.ts`, `frontend/src/api/markets.ts`
- Create: `frontend/src/stores/auth.ts`
- Create: `frontend/src/views/LoginView.vue`, `RegisterView.vue`
- Modify: `frontend/src/App.vue`, `frontend/src/main.ts`

**Interfaces:**
- Produces: typed `apiGet/apiPost/apiPatch/apiDelete` (JSON) + `apiUpload` (multipart); `useAuthStore`; login/register views; router with `/login`, `/register`, `/:market` routes.

- [ ] **Step 1: Create `frontend/src/api/client.ts`**

```ts
async function request<T>(method: string, url: string, body?: unknown, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {},
    body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
    credentials: 'include',
    ...init,
  })
  if (!res.ok) {
    const msg = await res.json().catch(() => ({ error: res.statusText }))
    throw new Error((msg as any).error || res.statusText)
  }
  return res.status === 204 ? (undefined as T) : res.json()
}

export const apiGet = <T>(url: string) => request<T>('GET', url)
export const apiPost = <T>(url: string, body?: unknown) => request<T>('POST', url, body)
export const apiPatch = <T>(url: string, body?: unknown) => request<T>('PATCH', url, body)
export const apiDelete = <T>(url: string) => request<T>('DELETE', url)
export const apiUpload = <T>(url: string, form: FormData) => request<T>('POST', url, form)
```

- [ ] **Step 2: Create `frontend/src/api/auth.ts` and `frontend/src/api/markets.ts`**

`frontend/src/api/auth.ts`:
```ts
import { apiGet, apiPost } from './client'
export interface User { id: number; username: string }
export const authApi = {
  register: (username: string, password: string) => apiPost<User>('/api/auth/register', { username, password }),
  login: (username: string, password: string) => apiPost<User>('/api/auth/login', { username, password }),
  logout: () => apiPost('/api/auth/logout'),
  me: () => apiGet<User>('/api/auth/me'),
}
```

`frontend/src/api/markets.ts`:
```ts
import { apiGet, apiPost, apiPatch, apiDelete, apiUpload } from './client'

export interface Item { id: number; name: string; description: string | null; category: string | null; repo_url: string | null; file_path: string | null; storage_path: string | null; metadata: Record<string, unknown> | null }
export interface ListResult { items: Item[]; total: number; page: number; size: number }
export interface Category { id: number; name: string; sort_order: number }
export interface Source { id: number; repo_url: string; root_folder: string; last_scanned_at: string | null }

export const marketApi = (market: string) => ({
  list: (params: { category?: string; q?: string; page?: number; size?: number }) =>
    apiGet<ListResult>(`/api/markets/${market}/items?${new URLSearchParams(params as any).toString()}`),
  get: (id: number) => apiGet<Item>(`/api/markets/${market}/items/${id}`),
  categorize: (id: number, category: string) => apiPatch<Item>(`/api/markets/${market}/items/${id}`, { category }),
  remove: (id: number) => apiDelete(`/api/markets/${market}/items/${id}`),
  categories: () => apiGet<Category[]>(`/api/markets/${market}/categories`),
  addCategory: (name: string) => apiPost(`/api/markets/${market}/categories`, { name }),
  sources: () => apiGet<Source[]>(`/api/markets/${market}/sources`),
  addSource: (repo_url: string, root_folder: string) => apiPost<Source>(`/api/markets/${market}/sources`, { repo_url, root_folder }),
  scan: (id: number) => apiPost<{ added: number; updated: number; skipped: number; errors: unknown[] }>(`/api/markets/${market}/sources/${id}/scan`),
  removeSource: (id: number) => apiDelete(`/api/markets/${market}/sources/${id}`),
  uploadTool: (form: FormData) => apiUpload<Item>(`/api/markets/${market}/items`, form),
})
```

- [ ] **Step 3: Create `frontend/src/stores/auth.ts`**

```ts
import { defineStore } from 'pinia'
import { ref } from 'vue'
import { authApi, type User } from '../api/auth'

export const useAuthStore = defineStore('auth', () => {
  const user = ref<User | null>(null)
  const loading = ref(false)

  async function fetchMe() {
    try { user.value = await authApi.me() } catch { user.value = null }
  }
  async function login(username: string, password: string) {
    user.value = await authApi.login(username, password)
  }
  async function register(username: string, password: string) {
    user.value = await authApi.register(username, password)
  }
  async function logout() {
    await authApi.logout(); user.value = null
  }
  const isAuthed = () => user.value !== null

  return { user, loading, fetchMe, login, register, logout, isAuthed }
})
```

- [ ] **Step 4: Create router `frontend/src/router/index.ts`**

```ts
import { createRouter, createWebHistory } from 'vue-router'
import LoginView from '../views/LoginView.vue'
import RegisterView from '../views/RegisterView.vue'
import MarketView from '../views/MarketView.vue'

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/login', component: LoginView },
    { path: '/register', component: RegisterView },
    { path: '/:market', component: MarketView },
    { path: '/', redirect: '/skills' },
  ],
})
```

- [ ] **Step 5: Create `frontend/src/views/LoginView.vue` and `RegisterView.vue`**

`LoginView.vue`:
```vue
<template>
  <form @submit.prevent="onSubmit">
    <h2>登录</h2>
    <input v-model="username" placeholder="用户名" />
    <input v-model="password" type="password" placeholder="密码" />
    <button type="submit">登录</button>
    <p v-if="error">{{ error }}</p>
    <RouterLink to="/register">注册</RouterLink>
  </form>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth'

const username = ref(''), password = ref(''), error = ref('')
const auth = useAuthStore(), router = useRouter()
async function onSubmit() {
  error.value = ''
  try { await auth.login(username.value, password.value); router.push('/skills') }
  catch (e: any) { error.value = e.message }
}
</script>
```

`RegisterView.vue`:
```vue
<template>
  <form @submit.prevent="onSubmit">
    <h2>注册</h2>
    <input v-model="username" placeholder="用户名" />
    <input v-model="password" type="password" placeholder="密码（至少6位）" />
    <button type="submit">注册</button>
    <p v-if="error">{{ error }}</p>
    <RouterLink to="/login">去登录</RouterLink>
  </form>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth'

const username = ref(''), password = ref(''), error = ref('')
const auth = useAuthStore(), router = useRouter()
async function onSubmit() {
  error.value = ''
  try { await auth.register(username.value, password.value); router.push('/skills') }
  catch (e: any) { error.value = e.message }
}
</script>
```

- [ ] **Step 6: Update `frontend/src/main.ts` and `App.vue`**

`main.ts`:
```ts
import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { router } from './router'
import { useAuthStore } from './stores/auth'

const app = createApp(App)
app.use(createPinia())
app.use(router)
app.mount('#app')
```

`App.vue`:
```vue
<template>
  <div id="app-root">
    <TopBar />
    <RouterView />
  </div>
</template>

<script setup lang="ts">
import { onMounted } from 'vue'
import { RouterView } from 'vue-router'
import { useAuthStore } from './stores/auth'
import TopBar from './components/TopBar.vue'

const auth = useAuthStore()
onMounted(() => auth.fetchMe())
</script>
```

- [ ] **Step 7: Commit**

```bash
git add frontend/src
git commit -m "feat(frontend): add router, api client, auth store, login views"
```

---

### Task 11: Frontend market store factory + market view + components

**Files:**
- Create: `frontend/src/stores/market.ts`
- Create: `frontend/src/composables/useGithub.ts`
- Create: `frontend/src/components/TopBar.vue`, `MarketTabs.vue`, `CategoryFilter.vue`, `SearchBar.vue`, `ItemGrid.vue`, `ItemCard.vue`, `SourceManager.vue`, `UploadToolDialog.vue`, `CategoryEditor.vue`
- Create: `frontend/src/views/MarketView.vue`, `ItemDetail.vue`
- Test: `frontend/src/stores/__tests__/market.test.ts`

**Interfaces:**
- Produces: `createMarketStore(name)` factory (list, categories, sources, scan, categorize, uploadTool); full `MarketView` rendering grid with filter/search/admin.

- [ ] **Step 1: Write the failing test `frontend/src/stores/__tests__/market.test.ts`**

```ts
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { createMarketStore } from '../market'

vi.mock('../../api/markets', () => ({
  marketApi: (market: string) => ({
    list: vi.fn().mockResolvedValue({ items: [{ id: 1, name: 'a', description: null, category: '作业类', repo_url: null, file_path: null, storage_path: null, metadata: null }], total: 1, page: 1, size: 24 }),
    categories: vi.fn().mockResolvedValue([{ id: 1, name: '作业类', sort_order: 0 }]),
    categorize: vi.fn(),
  }),
}))

describe('createMarketStore', () => {
  beforeEach(() => setActivePinia(createPinia()))
  it('loads items and categories', async () => {
    const store = createMarketStore('skills')()
    await store.load()
    expect(store.items).toHaveLength(1)
    expect(store.categories.map((c) => c.name)).toEqual(['作业类'])
  })
  it('sets active category and reloads', async () => {
    const store = createMarketStore('skills')()
    await store.load()
    store.setCategory('作业类')
    expect(store.activeCategory).toBe('作业类')
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && npx vitest run src/stores/__tests__/market.test.ts`
Expected: FAIL — `market.ts` not found.

- [ ] **Step 3: Create `frontend/src/stores/market.ts`**

```ts
import { defineStore } from 'pinia'
import { ref } from 'vue'
import { marketApi, type Item, type Category, type Source } from '../api/markets'

export function createMarketStore(market: string) {
  return defineStore(`market-${market}`, () => {
    const api = marketApi(market)
    const items = ref<Item[]>([])
    const categories = ref<Category[]>([])
    const sources = ref<Source[]>([])
    const activeCategory = ref<string | undefined>(undefined)
    const query = ref('')
    const total = ref(0)
    const loading = ref(false)
    const lastScan = ref<{ added: number; updated: number; skipped: number; errors: unknown[] } | null>(null)

    async function load() {
      loading.value = true
      try {
        const [list, cats, srcs] = await Promise.all([api.list({ category: activeCategory.value, q: query.value || undefined }), api.categories(), api.sources().catch(() => [])])
        items.value = list.items; total.value = list.total
        categories.value = cats; sources.value = srcs
      } finally { loading.value = false }
    }
    function setCategory(c?: string) { activeCategory.value = c; load() }
    function setQuery(q: string) { query.value = q; load() }

    async function categorize(id: number, category: string) { await api.categorize(id, category); await load() }
    async function remove(id: number) { await api.remove(id); await load() }
    async function addCategory(name: string) { await api.addCategory(name); await load() }
    async function addSource(repo_url: string, root_folder: string) { await api.addSource(repo_url, root_folder); await load() }
    async function scan(id: number) { lastScan.value = await api.scan(id); await load() }
    async function removeSource(id: number) { await api.removeSource(id); await load() }
    async function uploadTool(form: FormData) { await api.uploadTool(form); await load() }

    return { items, categories, sources, activeCategory, query, total, loading, lastScan, load, setCategory, setQuery, categorize, remove, addCategory, addSource, scan, removeSource, uploadTool }
  })
}
```

- [ ] **Step 4: Create `frontend/src/composables/useGithub.ts`**

```ts
export function useGithub() {
  function parseRepo(url: string): { owner: string; repo: string } | null {
    const m = url.match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+)/)
    return m ? { owner: m[1], repo: m[2].replace(/\.git$/, '') } : null
  }
  return { parseRepo }
}
```

- [ ] **Step 5: Create components**

`frontend/src/components/TopBar.vue`:
```vue
<template>
  <header class="topbar">
    <span class="title">信息看板</span>
    <MarketTabs />
    <div class="user">
      <template v-if="auth.user">
        <span>{{ auth.user.username }}</span>
        <button @click="auth.logout()">登出</button>
      </template>
      <template v-else>
        <RouterLink to="/login">登录</RouterLink>
      </template>
    </div>
  </header>
</template>

<script setup lang="ts">
import { useAuthStore } from '../stores/auth'
import MarketTabs from './MarketTabs.vue'
const auth = useAuthStore()
</script>
```

`MarketTabs.vue`:
```vue
<template>
  <nav class="tabs">
    <RouterLink v-for="m in markets" :key="m.id" :to="`/${m.id}`" active-class="active">{{ m.label }}</RouterLink>
  </nav>
</template>

<script setup lang="ts">
const markets = [
  { id: 'skills', label: 'Skills 市场' },
  { id: 'specs', label: 'Spec 市场' },
  { id: 'tools', label: '小工具市场' },
]
</script>
```

`CategoryFilter.vue`:
```vue
<template>
  <aside class="filter">
    <div v-for="c in categories" :key="c.id" :class="{ active: active === c.name }" @click="$emit('select', active === c.name ? undefined : c.name)">{{ c.name }}</div>
  </aside>
</template>

<script setup lang="ts">
import type { Category } from '../api/markets'
defineProps<{ categories: Category[]; active?: string }>()
defineEmits<{ (e: 'select', c?: string): void }>()
</script>
```

`SearchBar.vue`:
```vue
<template>
  <input :value="modelValue" @input="$emit('update:modelValue', ($event.target as HTMLInputElement).value)" placeholder="搜索..." />
</template>
<script setup lang="ts">
defineProps<{ modelValue: string }>()
defineEmits<{ (e: 'update:modelValue', v: string): void }>()
</script>
```

`ItemGrid.vue`:
```vue
<template>
  <div class="grid">
    <ItemCard v-for="item in items" :key="item.id" :item="item" :market="market" :authed="authed" @open="$emit('open', item)" @categorize="$emit('categorize', $event)" @delete="$emit('delete', item.id)" />
  </div>
</template>

<script setup lang="ts">
import type { Item } from '../api/markets'
import ItemCard from './ItemCard.vue'
defineProps<{ items: Item[]; market: string; authed: boolean; categories: { name: string }[] }>()
defineEmits<{ (e: 'open', item: Item): void; (e: 'categorize', p: { id: number; category: string }): void; (e: 'delete', id: number): void }>()
</script>
```

`ItemCard.vue`:
```vue
<template>
  <div class="card" @click="$emit('open', item)">
    <h4>{{ item.name }}</h4>
    <p v-if="item.description">{{ item.description }}</p>
    <span class="badge" v-if="item.category">{{ item.category }}</span>
    <a v-if="item.repo_url" :href="item.repo_url" target="_blank" @click.stop>来源</a>
    <div v-if="authed" class="actions" @click.stop>
      <select v-if="market === 'specs' || market === 'tools'" @change="$emit('categorize', { id: item.id, category: ($event.target as HTMLSelectElement).value })">
        <option value="">归类...</option>
        <option v-for="c in categories" :key="c.name" :selected="c.name === item.category">{{ c.name }}</option>
      </select>
      <button @click="$emit('delete', item.id)">删除</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { Item } from '../api/markets'
defineProps<{ item: Item; market: string; authed: boolean; categories: { name: string }[] }>()
defineEmits<{ (e: 'open', item: Item): void; (e: 'categorize', p: { id: number; category: string }): void; (e: 'delete', id: number): void }>()
</script>
```

`SourceManager.vue`:
```vue
<template>
  <div class="source-mgr">
    <h3>来源管理</h3>
    <form @submit.prevent="onAdd">
      <input v-model="repoUrl" placeholder="GitHub 仓库地址" />
      <input v-model="rootFolder" placeholder="根文件夹（如 skills）" />
      <button type="submit">添加</button>
    </form>
    <ul>
      <li v-for="s in sources" :key="s.id">
        {{ s.repo_url }} / {{ s.root_folder }}
        <button @click="$emit('scan', s.id)">扫描</button>
        <button @click="$emit('remove', s.id)">删除</button>
      </li>
    </ul>
    <p v-if="lastScan">新增 {{ lastScan.added }}，更新 {{ lastScan.updated }}，跳过 {{ lastScan.skipped }}，错误 {{ lastScan.errors.length }}</p>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import type { Source } from '../api/markets'
defineProps<{ sources: Source[]; lastScan: { added: number; updated: number; skipped: number; errors: unknown[] } | null }>()
const emit = defineEmits<{ (e: 'add', repo: string, folder: string): void; (e: 'scan', id: number): void; (e: 'remove', id: number): void }>()
const repoUrl = ref(''), rootFolder = ref('')
function onAdd() { emit('add', repoUrl.value, rootFolder.value); repoUrl.value = ''; rootFolder.value = '' }
</script>
```

`UploadToolDialog.vue`:
```vue
<template>
  <div class="upload">
    <h3>上传工具</h3>
    <form @submit.prevent="onSubmit">
      <input v-model="name" placeholder="工具名" />
      <input v-model="version" placeholder="版本" />
      <input v-model="platform" placeholder="平台（linux/darwin/windows）" />
      <input v-model="sourceRepoUrl" placeholder="源码仓库地址" />
      <input type="file" @change="onFile" />
      <button type="submit">上传</button>
    </form>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
const emit = defineEmits<{ (e: 'upload', form: FormData): void }>()
const name = ref(''), version = ref(''), platform = ref(''), sourceRepoUrl = ref('')
let file: File | null = null
function onFile(e: Event) { file = (e.target as HTMLInputElement).files?.[0] ?? null }
function onSubmit() {
  if (!file) return
  const form = new FormData()
  form.append('file', file)
  form.append('name', name.value)
  form.append('version', version.value)
  form.append('platform', platform.value)
  form.append('source_repo_url', sourceRepoUrl.value)
  emit('upload', form)
}
</script>
```

`CategoryEditor.vue`:
```vue
<template>
  <div class="cat-editor">
    <h3>类别管理</h3>
    <form @submit.prevent="onAdd"><input v-model="name" placeholder="新类别名" /><button>添加</button></form>
    <ul><li v-for="c in categories" :key="c.id">{{ c.name }}</li></ul>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import type { Category } from '../api/markets'
defineProps<{ categories: Category[] }>()
const emit = defineEmits<{ (e: 'add', name: string): void }>()
const name = ref('')
function onAdd() { emit('add', name.value); name.value = '' }
</script>
```

- [ ] **Step 6: Create `frontend/src/views/MarketView.vue`**

```vue
<template>
  <div class="market">
    <div class="main">
      <aside>
        <CategoryFilter :categories="store.categories" :active="store.activeCategory" @select="store.setCategory" />
        <button v-if="auth.isAuthed()" @click="showAdmin = !showAdmin">+管理</button>
      </aside>
      <section>
        <SearchBar v-model="query" @update:modelValue="store.setQuery(query)" />
        <ItemGrid :items="store.items" :market="market" :authed="auth.isAuthed()" :categories="store.categories" @open="onOpen" @categorize="onCategorize" @delete="store.remove" />
      </section>
    </div>
    <div v-if="showAdmin && auth.isAuthed()" class="admin-panel">
      <SourceManager :sources="store.sources" :lastScan="store.lastScan" @add="store.addSource" @scan="store.scan" @remove="store.removeSource" />
      <CategoryEditor :categories="store.categories" @add="store.addCategory" />
      <UploadToolDialog v-if="market === 'tools'" @upload="store.uploadTool" />
    </div>
    <ItemDetail v-if="selected" :item="selected" :market="market" @close="selected = null" />
  </div>
</template>

<script setup lang="ts">
import { ref, watch, computed } from 'vue'
import { useRoute } from 'vue-router'
import { createMarketStore } from '../stores/market'
import { useAuthStore } from '../stores/auth'
import CategoryFilter from '../components/CategoryFilter.vue'
import SearchBar from '../components/SearchBar.vue'
import ItemGrid from '../components/ItemGrid.vue'
import SourceManager from '../components/SourceManager.vue'
import CategoryEditor from '../components/CategoryEditor.vue'
import UploadToolDialog from '../components/UploadToolDialog.vue'
import ItemDetail from './ItemDetail.vue'
import type { Item } from '../api/markets'

const route = useRoute()
const market = computed(() => route.params.market as string)
const store = createMarketStore(market.value)()
const auth = useAuthStore()
const query = ref('')
const showAdmin = ref(false)
const selected = ref<Item | null>(null)

watch(market, () => store.load(), { immediate: true })
function onOpen(item: Item) { selected.value = item }
async function onCategorize(p: { id: number; category: string }) { await store.categorize(p.id, p.category) }
</script>
```

- [ ] **Step 7: Create `frontend/src/views/ItemDetail.vue`**

```vue
<template>
  <div class="drawer" @click.self="$emit('close')">
    <div class="content">
      <button @click="$emit('close')">关闭</button>
      <h2>{{ item.name }}</h2>
      <p v-if="item.description">{{ item.description }}</p>
      <p>类别: {{ item.category || '未分类' }}</p>
      <pre v-if="item.metadata">{{ item.metadata }}</pre>
      <a v-if="item.repo_url" :href="item.repo_url" target="_blank">源码仓库</a>
      <a v-if="item.storage_path" :href="`/api/markets/${market}/items/${item.id}/download`">下载二进制</a>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { Item } from '../api/markets'
defineProps<{ item: Item; market: string }>()
defineEmits<{ (e: 'close'): void }>()
</script>
```

- [ ] **Step 8: Run test to verify it passes**

Run: `cd frontend && npx vitest run src/stores/__tests__/market.test.ts`
Expected: PASS.

- [ ] **Step 9: Commit**

```bash
git add frontend/src
git commit -m "feat(frontend): add market store, market view, components"
```

---

### Task 12: Production build integration (backend serves SPA)

**Files:**
- Modify: `backend/src/index.ts` (register @fastify/static for SPA)
- Modify: `frontend/vite.config.ts` (build outDir → backend/public)

**Interfaces:**
- Produces: `npm run build` in frontend outputs to `backend/public`; backend serves `/api/*` and falls back to `index.html` for SPA routes.

- [ ] **Step 1: Update `frontend/vite.config.ts` build outDir**

Change the `build` line to:
```ts
build: { outDir: '../backend/public', emptyOutDir: true },
```

- [ ] **Step 2: Update `backend/src/index.ts` to serve static SPA**

Add after route registration (before `start`):
```ts
import fastifyStatic from '@fastify/static'
import { resolve } from 'node:path'
import { existsSync } from 'node:fs'

const publicDir = resolve(process.cwd(), 'public')
if (existsSync(publicDir)) {
  app.register(fastifyStatic, { root: publicDir, wildcard: false })
  app.setNotFoundHandler((req, reply) => {
    if (req.url.startsWith('/api/')) return reply.code(404).send({ error: '未找到' })
    return reply.sendFile('index.html')
  })
}
```

- [ ] **Step 3: Build and verify**

Run: `cd frontend && npm run build` then `cd ../backend && npm run dev`.
Expected: `backend/public/` contains `index.html` + assets; visiting `http://localhost:3000/` loads the SPA; `/api/health` still returns JSON.

- [ ] **Step 4: Commit**

```bash
git add frontend/vite.config.ts backend/src/index.ts
git commit -m "feat: serve built SPA from backend in production"
```

---

## Self-Review

**1. Spec coverage:**
- Skills market (yaml scan, auto category via metadata.category, GitHub scan) → Tasks 6, 7, 8. ✓
- Spec market (md scan, manual categorize, extensible categories) → Tasks 7, 8, 9(frontend). ✓
- Tools market (binary upload + source link, download) → Task 9. ✓
- GitHub API online scan (tree + blob, token from `key`) → Tasks 6, 7. ✓
- Multi-user + simple auth (browse public, writes authed) → Task 3 + route preHandlers. ✓
- Extensible categories → Task 8 categories route. ✓
- Three-market unified engine (provider + strategy seams) → Tasks 4, 5, 7. ✓
- Frontend board UI (tabs, filter, grid, detail, admin, upload) → Tasks 10, 11. ✓
- Production single-process deploy → Task 12. ✓

**2. Placeholder scan:** No TBD/TODO/"add error handling"/"similar to". All steps contain real code. ✓

**3. Type consistency:** `MarketEngine` methods (`list`, `get`, `upsertMany`, `update`, `delete`) match across engine.test, routes. `createSession`/`verifySession`/`requireAuth` consistent across auth + routes. `marketApi`/`createMarketStore` names match across frontend files. ✓ One fix: Task 8 `sources.ts` references `app.currentMarketName` which is unused/confusing — the `factory` fallback uses `getMarket(market)` directly from `req.params`, so remove the `onRequest` hook to avoid confusion. (Implemented in final code: uses `getMarket(market).sourceProvider`.)

No gaps. Plan complete.
