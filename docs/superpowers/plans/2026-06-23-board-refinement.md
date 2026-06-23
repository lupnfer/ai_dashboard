# Board Refinement Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Align the board implementation with the 2026-06-19 spec (fix backend gaps) and polish the frontend with a 极简黑白 UI system.

**Architecture:** Conservative incremental changes — no rewrites of the market engine, store factory, or API client. Backend gets targeted fixes; frontend gets a single global CSS file plus per-component template/style rewrites.

**Tech Stack:** Fastify + TypeScript + better-sqlite3 (backend); Vue 3 + Vite + Pinia (frontend); Vitest (test).

**Spec:** `docs/superpowers/specs/2026-06-23-board-refinement-design.md`

---

## File Structure

**Backend (modify):**
- `backend/src/index.ts` — register `@fastify/static` for SPA serving
- `backend/src/routes/markets.ts` — `validateMarket` hook + PATCH skills rejects category
- `backend/src/routes/categories.ts` — `validateMarket` hook
- `backend/src/routes/sources.ts` — `validateMarket` hook + `scanned` field in scan response
- `backend/src/markets/providers/github-scanner.ts` — return `{ items, errors }`, extract description
- `backend/src/markets/types.ts` — `ScanResult` type

**Backend (new):**
- `backend/src/routes/validate-market.ts` — shared `validateMarket` preHandler

**Backend tests (modify):**
- `backend/test/markets.routes.test.ts` — invalid market 404, PATCH skills rejects category
- `backend/test/sources.routes.test.ts` — `scanned` field, `errors[]` passthrough
- `backend/test/github-scanner.test.ts` — `{ items, errors }` shape, description extraction, error collection

**Root (new):**
- `package.json` — workspace build/start scripts

**Frontend (new):**
- `frontend/src/styles/global.css` — design tokens + base styles + component classes
- `frontend/src/components/Pagination.vue` — pagination component

**Frontend (modify):**
- `frontend/src/main.ts` — import global.css
- `frontend/src/stores/market.ts` — `page` state + pagination wiring
- `frontend/src/views/MarketView.vue` — layout + pagination + loading/empty/error states
- `frontend/src/views/ItemDetail.vue` — metadata-first drawer redesign
- `frontend/src/views/LoginView.vue` / `RegisterView.vue` — minimal card style
- `frontend/src/components/TopBar.vue` / `MarketTabs.vue` / `CategoryFilter.vue` / `SearchBar.vue` / `ItemGrid.vue` / `ItemCard.vue` / `SourceManager.vue` / `CategoryEditor.vue` / `UploadToolDialog.vue` — restyle

**Frontend (delete):**
- `frontend/src/composables/useGithub.ts`

---

## Task 1: Shared `validateMarket` preHandler (TDD)

**Files:**
- Create: `backend/src/routes/validate-market.ts`
- Test: `backend/test/markets.routes.test.ts`

- [ ] **Step 1: Write the failing test**

Append to `backend/test/markets.routes.test.ts` inside the `describe('market routes', ...)` block:

```ts
  it('rejects unknown market with 404', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/markets/unknown/items' })
    expect(res.statusCode).toBe(404)
    expect(res.json().error).toBe('未知市场')
  })

  it('rejects unknown market on categories route', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/markets/unknown/categories' })
    expect(res.statusCode).toBe(404)
  })
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npm test -- markets.routes.test.ts`
Expected: FAIL — the new tests fail (currently returns 200 or 500, not 404).

- [ ] **Step 3: Create the shared validator**

Create `backend/src/routes/validate-market.ts`:

```ts
import type { FastifyRequest, FastifyReply } from 'fastify'

const VALID = new Set(['skills', 'specs', 'tools'])

export async function validateMarket(req: FastifyRequest, reply: FastifyReply) {
  const { market } = req.params as { market: string }
  if (!VALID.has(market)) {
    reply.code(404).send({ error: '未知市场' })
    return
  }
}
```

- [ ] **Step 4: Wire validator into markets route**

In `backend/src/routes/markets.ts`, add at the top of `marketRoutes`:

```ts
import { validateMarket } from './validate-market.js'

export async function marketRoutes(app: FastifyInstance) {
  app.addHook('preHandler', validateMarket)
  // ... existing routes
}
```

- [ ] **Step 5: Wire validator into categories route**

In `backend/src/routes/categories.ts`:

```ts
import type { FastifyInstance } from 'fastify'
import { getDb } from '../db/db.js'
import { requireAuth } from './auth.js'
import { validateMarket } from './validate-market.js'

export async function categoryRoutes(app: FastifyInstance) {
  app.addHook('preHandler', validateMarket)
  // ... existing routes
}
```

- [ ] **Step 6: Wire validator into sources route**

In `backend/src/routes/sources.ts`, add inside `sourceRoutes`:

```ts
import { validateMarket } from './validate-market.js'

export async function sourceRoutes(app: FastifyInstance, opts: ScanDeps & FastifyPluginOptions) {
  app.addHook('preHandler', validateMarket)
  // ... existing routes
}
```

- [ ] **Step 7: Run all tests to verify pass**

Run: `cd backend && npm test`
Expected: PASS — all existing tests still pass, plus the two new ones.

- [ ] **Step 8: Commit**

```bash
git add backend/src/routes/validate-market.ts backend/src/routes/markets.ts backend/src/routes/categories.ts backend/src/routes/sources.ts backend/test/markets.routes.test.ts
git commit -m "feat(routes): validate :market param, return 404 on unknown"
```

---

## Task 2: PATCH skills rejects manual category (TDD)

**Files:**
- Modify: `backend/src/routes/markets.ts:28-38`
- Test: `backend/test/markets.routes.test.ts`

- [ ] **Step 1: Write the failing test**

Append to `backend/test/markets.routes.test.ts`:

```ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npm test -- markets.routes.test.ts`
Expected: FAIL — first new test fails (skills PATCH currently accepts category silently).

- [ ] **Step 3: Update PATCH handler**

In `backend/src/routes/markets.ts`, replace the PATCH handler:

```ts
  app.patch('/items/:id', { preHandler: requireAuth }, async (req, reply) => {
    const { market, id } = req.params as { market: string; id: string }
    const body = req.body as { category?: string; metadata?: Record<string, unknown> }
    const cfg = getMarket(market)
    if (body.category !== undefined) {
      if (market === 'skills') {
        return reply.code(400).send({ error: 'skills 不支持手动归类' })
      }
      try { cfg.categoryStrategy.validateManual?.(body.category) }
      catch { return reply.code(400).send({ error: '非法类别' }) }
    }
    new MarketEngine(market).update(Number(id), body)
    return new MarketEngine(market).get(Number(id))
  })
```

- [ ] **Step 4: Run all tests to verify pass**

Run: `cd backend && npm test`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add backend/src/routes/markets.ts backend/test/markets.routes.test.ts
git commit -m "feat(routes): reject manual category on skills market"
```

---

## Task 3: Scanner returns `{ items, errors }` (TDD)

**Files:**
- Modify: `backend/src/markets/types.ts`
- Modify: `backend/src/markets/providers/github-scanner.ts`
- Test: `backend/test/github-scanner.test.ts`

- [ ] **Step 1: Write the failing test**

Append to `backend/test/github-scanner.test.ts`:

```ts
  it('collects per-file errors instead of swallowing them', async () => {
    const client = {
      getDefaultBranch: vi.fn().mockResolvedValue('main'),
      listTree: vi.fn().mockResolvedValue([
        { path: 'skills/a.yaml', sha: 's1', type: 'blob' },
        { path: 'skills/b.yaml', sha: 's2', type: 'blob' },
      ]),
      getBlob: vi.fn()
        .mockResolvedValueOnce('metadata:\n  category: 作业类\n')
        .mockRejectedValueOnce(new Error('boom')),
    } as unknown as GitHubClient
    const scanner = new GitHubScanner(client, ['.yaml'])
    const result = await scanner.scan('https://github.com/o/r', 'skills')
    expect(result.items).toHaveLength(1)
    expect(result.items[0].name).toBe('a')
    expect(result.errors).toHaveLength(1)
    expect(result.errors[0].path).toBe('skills/b.yaml')
    expect(result.errors[0].reason).toBe('boom')
  })
```

Update existing tests to use `result.items`:

In `backend/test/github-scanner.test.ts`, replace each `const items = await scanner.scan(...)` / `expect(items)...` with `const result = await scanner.scan(...)` / `expect(result.items)...`. Specifically:

- Test 1 "skills scanner parses yaml": change `const items = await scanner.scan('https://github.com/o/r', 'skills')` → `const result = await scanner.scan(...)`, and `expect(items)...` → `expect(result.items)...` (3 assertions).
- Test 2 "specs scanner collects md": same pattern (2 assertions).
- Test 3 "skips files outside root folder": same pattern (2 assertions).

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npm test -- github-scanner.test.ts`
Expected: FAIL — `scan` currently returns `RawItem[]`, no `errors` field.

- [ ] **Step 3: Add `ScanResult` type**

In `backend/src/markets/types.ts`, add at the bottom:

```ts
export interface ScanError {
  path: string
  reason: string
}

export interface ScanResult {
  items: RawItem[]
  errors: ScanError[]
}
```

Update `SourceProvider` interface:

```ts
export interface SourceProvider<T = RawItem> {
  scan(repoUrl: string, rootFolder: string): Promise<ScanResult>
  ingestUpload?(upload: UploadInput): Promise<RawItem>
}
```

- [ ] **Step 4: Update `GitHubScanner.scan`**

In `backend/src/markets/providers/github-scanner.ts`, replace the `scan` method:

```ts
  async scan(repoUrl: string, rootFolder: string): Promise<ScanResult> {
    const { owner, repo, branch } = parseRepoUrl(repoUrl)
    const ref = branch ?? await this.client.getDefaultBranch(owner, repo)
    const tree = await this.client.listTree(owner, repo, ref)
    const prefix = rootFolder ? rootFolder.replace(/\/$/, '') + '/' : ''
    const matched = tree.filter((e) => {
      if (prefix && !e.path.startsWith(prefix)) return false
      return this.extensions.some((ext) => e.path.endsWith(ext))
    })
    const items: RawItem[] = []
    const errors: ScanError[] = []
    for (const entry of matched) {
      try {
        const content = await this.client.getBlob(owner, repo, entry.sha)
        const name = entry.path.split('/').pop()!.replace(/\.[^.]+$/, '')
        const { metadata, description } = this.parse(content, entry.path)
        items.push({ name, description, metadata, repoUrl, filePath: entry.path, contentRef: entry.sha })
      } catch (e: any) {
        errors.push({ path: entry.path, reason: e?.message ?? String(e) })
      }
    }
    return { items, errors }
  }
```

Add `ScanResult` to the import at the top:

```ts
import type { RawItem, SourceProvider, ScanResult } from '../types.js'
```

Rename the existing `parseMetadata` method to `parse` and have it return `{ metadata, description: undefined }` (description extraction comes in Task 5). Replace the existing `parseMetadata` method:

```ts
  private parse(content: string, path: string): { metadata: Record<string, unknown>; description?: string } {
    if (path.endsWith('.yaml') || path.endsWith('.yml')) {
      const doc = parse(content)
      return { metadata: (doc && typeof doc === 'object' ? doc.metadata ?? doc : {}) as Record<string, unknown> }
    }
    const m = content.match(/^#\s+(.+)$/)
    return { metadata: m ? { title: m[1] } : {} }
  }
```

- [ ] **Step 5: Update `UploadProvider.scan` to match new return type**

In `backend/src/markets/providers/upload-provider.ts`, replace the `scan` method:

```ts
  async scan(): Promise<ScanResult> {
    return { items: [], errors: [] }
  }
```

Add the import at the top:

```ts
import type { RawItem, SourceProvider, UploadInput, ScanResult } from '../types.js'
```

- [ ] **Step 6: Run scanner tests to verify pass**

Run: `cd backend && npm test -- github-scanner.test.ts`
Expected: PASS

- [ ] **Step 7: Update sources route stub & callers**

The `sources.routes.test.ts` stub returns `RawItem[]` — update it to return `{ items, errors: [] }`:

In `backend/test/sources.routes.test.ts`:

```ts
const stubScanner = { scan: vi.fn().mockResolvedValue({
  items: [
    { name: 'a', metadata: { category: '作业类' }, repoUrl: 'https://github.com/o/r', filePath: 'skills/a.yaml', contentRef: 's1' },
  ],
  errors: [],
}) }
```

In `backend/src/routes/sources.ts`, update the scan handler:

```ts
  app.post('/:id/scan', { preHandler: requireAuth }, async (req, reply) => {
    const { market, id } = req.params as { market: string; id: string }
    const src = getDb().prepare('SELECT * FROM sources WHERE id=? AND market=?').get(id, market) as { id: number; repo_url: string; root_folder: string } | undefined
    if (!src) return reply.code(404).send({ error: '来源不存在' })
    const scanner = opts.scannerFactory ? opts.scannerFactory() : getMarket(market).sourceProvider
    let items: RawItem[] = []
    let errors: { path: string; reason: string }[] = []
    try {
      const result = await scanner.scan(src.repo_url, src.root_folder)
      items = result.items
      errors = result.errors
    } catch (e: any) {
      if (e.rateLimited) return reply.code(429).header('Retry-After', e.retryAfter ?? '60').send({ error: 'GitHub API 限流' })
      return reply.code(400).send({ error: e.message })
    }
    const result = new MarketEngine(market).upsertMany(items, src.id, req.user!.id)
    getDb().prepare('UPDATE sources SET last_scanned_at = datetime(\'now\') WHERE id=?').run(id)
    return { scanned: items.length + errors.length, ...result, errors }
  })
```

- [ ] **Step 8: Run all tests to verify pass**

Run: `cd backend && npm test`
Expected: PASS

- [ ] **Step 9: Commit**

```bash
git add backend/src/markets/types.ts backend/src/markets/providers/github-scanner.ts backend/src/markets/providers/upload-provider.ts backend/src/routes/sources.ts backend/test/github-scanner.test.ts backend/test/sources.routes.test.ts
git commit -m "feat(scanner): collect per-file errors, return { items, errors }"
```

---

## Task 4: Scan response includes `scanned` field (TDD)

**Files:**
- Test: `backend/test/sources.routes.test.ts`

(This is already implemented in Task 3 step 7 — `scanned: items.length + errors.length` in the response. This task adds the test assertion explicitly.)

- [ ] **Step 1: Write the failing test assertion**

In `backend/test/sources.routes.test.ts`, inside the `'scan runs scanner and upserts results'` test, after the `expect(scan.json().added).toBe(1)` line, add:

```ts
    expect(scan.json().scanned).toBe(1)
    expect(scan.json().errors).toEqual([])
```

Add a new test for errors passthrough:

```ts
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
```

- [ ] **Step 2: Run test to verify pass**

Run: `cd backend && npm test -- sources.routes.test.ts`
Expected: PASS (implementation already done in Task 3).

- [ ] **Step 3: Commit**

```bash
git add backend/test/sources.routes.test.ts
git commit -m "test(sources): assert scanned field and errors[] passthrough"
```

---

## Task 5: Description extraction from yaml and markdown (TDD)

**Files:**
- Modify: `backend/src/markets/providers/github-scanner.ts`
- Test: `backend/test/github-scanner.test.ts`

- [ ] **Step 1: Write the failing tests**

Append to `backend/test/github-scanner.test.ts`:

```ts
  it('extracts description from skills yaml top-level description', async () => {
    const yamlContent = 'description: scans github repos\nmetadata:\n  category: 作业类\n'
    const client = {
      getDefaultBranch: vi.fn().mockResolvedValue('main'),
      listTree: vi.fn().mockResolvedValue([{ path: 'skills/a.yaml', sha: 's1', type: 'blob' }]),
      getBlob: vi.fn().mockResolvedValue(yamlContent),
    } as unknown as GitHubClient
    const result = await new GitHubScanner(client, ['.yaml']).scan('https://github.com/o/r', 'skills')
    expect(result.items[0].description).toBe('scans github repos')
  })

  it('extracts description from skills yaml metadata.description', async () => {
    const yamlContent = 'metadata:\n  category: 作业类\n  description: metadata-level desc\n'
    const client = {
      getDefaultBranch: vi.fn().mockResolvedValue('main'),
      listTree: vi.fn().mockResolvedValue([{ path: 'skills/a.yaml', sha: 's1', type: 'blob' }]),
      getBlob: vi.fn().mockResolvedValue(yamlContent),
    } as unknown as GitHubClient
    const result = await new GitHubScanner(client, ['.yaml']).scan('https://github.com/o/r', 'skills')
    expect(result.items[0].description).toBe('metadata-level desc')
  })

  it('extracts description from specs md first non-heading line', async () => {
    const md = '# Title\n\nFirst paragraph that describes the spec.\n\nMore content.\n'
    const client = {
      getDefaultBranch: vi.fn().mockResolvedValue('main'),
      listTree: vi.fn().mockResolvedValue([{ path: 'specs/x.md', sha: 's1', type: 'blob' }]),
      getBlob: vi.fn().mockResolvedValue(md),
    } as unknown as GitHubClient
    const result = await new GitHubScanner(client, ['.md']).scan('https://github.com/o/r', 'specs')
    expect(result.items[0].description).toBe('First paragraph that describes the spec.')
  })

  it('leaves description undefined when md has only headings', async () => {
    const md = '# Title\n## Section\n'
    const client = {
      getDefaultBranch: vi.fn().mockResolvedValue('main'),
      listTree: vi.fn().mockResolvedValue([{ path: 'specs/x.md', sha: 's1', type: 'blob' }]),
      getBlob: vi.fn().mockResolvedValue(md),
    } as unknown as GitHubClient
    const result = await new GitHubScanner(client, ['.md']).scan('https://github.com/o/r', 'specs')
    expect(result.items[0].description).toBeUndefined()
  })
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npm test -- github-scanner.test.ts`
Expected: FAIL — the four new tests fail (description is currently `undefined`).

- [ ] **Step 3: Implement description extraction**

In `backend/src/markets/providers/github-scanner.ts`, replace the `parse` method:

```ts
  private parse(content: string, path: string): { metadata: Record<string, unknown>; description?: string } {
    if (path.endsWith('.yaml') || path.endsWith('.yml')) {
      const doc = parse(content) as any
      const meta = (doc && typeof doc === 'object' ? doc.metadata ?? doc : {}) as Record<string, unknown>
      const desc = typeof doc?.description === 'string'
        ? doc.description
        : typeof doc?.metadata?.description === 'string' ? doc.metadata.description : undefined
      return { metadata: meta, description: desc }
    }
    const lines = content.split('\n')
    const meta: Record<string, unknown> = {}
    const titleMatch = lines.find((l) => /^#\s+/.test(l))?.match(/^#\s+(.+)$/)
    if (titleMatch) meta.title = titleMatch[1]
    const bodyLine = lines.find((l) => l.trim() !== '' && !/^#+\s/.test(l))
    return { metadata: meta, description: bodyLine?.trim() }
  }
```

- [ ] **Step 4: Run scanner tests to verify pass**

Run: `cd backend && npm test -- github-scanner.test.ts`
Expected: PASS

- [ ] **Step 5: Run all tests to verify no regressions**

Run: `cd backend && npm test`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add backend/src/markets/providers/github-scanner.ts backend/test/github-scanner.test.ts
git commit -m "feat(scanner): extract description from yaml and markdown"
```

---

## Task 6: Remove unused `useGithub` composable

**Files:**
- Delete: `frontend/src/composables/useGithub.ts`

- [ ] **Step 1: Verify no imports reference it**

Run: `cd frontend && grep -rn "useGithub" src/`
Expected: no output (or only the definition file itself).

If anything imports it, stop and report — do not delete.

- [ ] **Step 2: Delete the file**

```bash
rm frontend/src/composables/useGithub.ts
rmdir frontend/src/composables 2>/dev/null || true
```

- [ ] **Step 3: Verify build**

Run: `cd frontend && npm run build`
Expected: build succeeds.

- [ ] **Step 4: Commit**

```bash
git add -A frontend/src/composables
git commit -m "chore(frontend): remove unused useGithub composable"
```

---

## Task 7: Production static serving + root build scripts

**Files:**
- Modify: `backend/src/index.ts`
- Create: `package.json` (root)

- [ ] **Step 1: Register `@fastify/static` in backend**

`@fastify/static` is already in `backend/package.json` deps. In `backend/src/index.ts`, replace the file contents:

```ts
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
```

- [ ] **Step 2: Create root `package.json`**

Create `/Users/lpf2026/MyCode/board/package.json`:

```json
{
  "name": "board",
  "private": true,
  "scripts": {
    "build": "npm --prefix frontend run build && npm --prefix backend run build",
    "start": "node backend/dist/index.js",
    "dev:frontend": "npm --prefix frontend run dev",
    "dev:backend": "npm --prefix backend run dev"
  }
}
```

- [ ] **Step 3: Run full build**

Run: `cd /Users/lpf2026/MyCode/board && npm run build`
Expected: both frontend and backend build successfully.

- [ ] **Step 4: Verify production serving**

Run: `cd /Users/lpf2026/MyCode/board && node backend/dist/index.js &`
Then: `curl -s http://localhost:3000/ | head -5`
Expected: HTML output (the SPA index.html).
Then: `curl -s http://localhost:3000/api/health`
Expected: `{"status":"ok"}`
Kill: `kill %1`

- [ ] **Step 5: Run backend tests to verify no regression**

Run: `cd backend && npm test`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add backend/src/index.ts package.json
git commit -m "feat(serve): serve built SPA from backend in production"
```

---

## Task 8: Global CSS — design tokens and base styles

**Files:**
- Create: `frontend/src/styles/global.css`
- Modify: `frontend/src/main.ts`

- [ ] **Step 1: Create the global CSS file**

Create `frontend/src/styles/global.css`:

```css
:root {
  --bg: #fafafa;
  --surface: #ffffff;
  --ink: #111111;
  --ink-soft: #555555;
  --ink-faint: #999999;
  --line: #111111;
  --line-soft: #e5e5e5;
  --error: #c00000;
  --font-serif: Georgia, 'Times New Roman', serif;
  --font-sans: -apple-system, BlinkMacSystemFont, system-ui, sans-serif;
  --font-mono: ui-monospace, SFMono-Regular, Menlo, monospace;
}

* { box-sizing: border-box; }

html, body, #app {
  margin: 0;
  padding: 0;
  min-height: 100vh;
}

body {
  background: var(--bg);
  color: var(--ink);
  font-family: var(--font-sans);
  font-size: 14px;
  line-height: 1.5;
}

a { color: var(--ink); text-decoration: none; }
a:hover { text-decoration: underline; }

button {
  background: var(--surface);
  color: var(--ink);
  border: 1px solid var(--ink);
  padding: 6px 12px;
  font-family: var(--font-sans);
  font-size: 12px;
  cursor: pointer;
}
button:hover { background: var(--ink); color: var(--surface); }

input, select {
  background: var(--surface);
  color: var(--ink);
  border: 1px solid var(--ink);
  padding: 6px 10px;
  font-family: var(--font-sans);
  font-size: 13px;
  outline: none;
}
input:focus, select:focus { border-bottom-width: 2px; }

h1, h2, h3, h4 { font-family: var(--font-serif); font-weight: 600; margin: 0; }
h1 { font-size: 20px; }
h2 { font-size: 16px; }
h3 { font-size: 14px; }
h4 { font-size: 13px; }

/* TopBar */
.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 24px;
  background: var(--surface);
  border-bottom: 1px solid var(--line);
}
.topbar .title { font-family: var(--font-serif); font-size: 18px; font-weight: 600; }
.topbar .user { display: flex; align-items: center; gap: 12px; font-size: 12px; }

/* MarketTabs */
.tabs { display: flex; gap: 24px; }
.tabs a {
  font-size: 13px;
  color: var(--ink-soft);
  padding-bottom: 4px;
  border-bottom: 1px solid transparent;
}
.tabs a.active {
  color: var(--ink);
  font-weight: 600;
  border-bottom-color: var(--ink);
  text-decoration: none;
}

/* MarketView layout */
.market { min-height: calc(100vh - 49px); }
.market .main { display: flex; }
.market aside {
  width: 200px;
  padding: 16px;
  border-right: 1px solid var(--line-soft);
  background: var(--surface);
}
.market section {
  flex: 1;
  padding: 16px 24px;
}

/* CategoryFilter */
.filter > div {
  padding: 6px 0;
  font-family: var(--font-serif);
  font-size: 13px;
  color: var(--ink-soft);
  cursor: pointer;
  border-bottom: 1px solid var(--line-soft);
}
.filter > div.active { color: var(--ink); }
.filter > div.active::before { content: '▣ '; }
.filter > div:not(.active)::before { content: '□ '; color: var(--ink-faint); }

/* SearchBar */
.search input {
  width: 100%;
  border: none;
  border-bottom: 1px solid var(--ink);
  padding: 6px 0;
  background: transparent;
}
.search input:focus { border-bottom-width: 2px; }

/* ItemGrid */
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 0;
  margin-top: 16px;
}

/* ItemCard */
.card {
  border: 1px solid var(--line);
  margin: -1px 0 0 -1px;
  padding: 12px;
  cursor: pointer;
  background: var(--surface);
  min-height: 80px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}
.card:hover { background: var(--bg); }
.card h4 { font-family: var(--font-serif); font-size: 14px; font-weight: 600; }
.card .meta {
  margin-top: 8px;
  padding-top: 4px;
  border-top: 1px solid var(--line);
  font-size: 9px;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--ink-soft);
}
.card .actions { display: flex; gap: 8px; margin-top: 8px; }
.card .actions select { font-size: 10px; padding: 2px 4px; }

/* Skeleton card */
.card.skeleton {
  border-style: dashed;
  color: var(--ink-faint);
  background: transparent;
  cursor: default;
}

/* ItemDetail drawer */
.drawer {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.3);
  display: flex;
  justify-content: flex-end;
  z-index: 100;
}
.drawer .content {
  width: 380px;
  background: var(--bg);
  border-left: 1px solid var(--line);
  padding: 24px;
  overflow-y: auto;
}
.drawer h2 { font-family: var(--font-serif); font-size: 20px; }
.drawer .desc { color: var(--ink-soft); font-size: 12px; margin-top: 4px; }
.drawer .kv {
  margin: 16px 0;
  border-top: 1px solid var(--line);
  border-bottom: 1px solid var(--line);
  padding: 8px 0;
  font-size: 11px;
}
.drawer .kv > div {
  display: flex;
  justify-content: space-between;
  padding: 2px 0;
}
.drawer .kv .k { color: var(--ink-soft); }
.drawer .meta-block {
  margin-top: 16px;
  font-size: 9px;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--ink-soft);
}
.drawer pre {
  background: var(--surface);
  border: 1px solid var(--line-soft);
  border-left: 2px solid var(--line);
  padding: 8px;
  font-family: var(--font-mono);
  font-size: 11px;
  margin-top: 4px;
  white-space: pre-wrap;
  word-break: break-word;
}
.drawer .links { margin-top: 16px; display: flex; flex-direction: column; gap: 4px; }
.drawer .links a { border-bottom: 1px solid var(--ink); display: inline-block; width: fit-content; font-size: 12px; }
.drawer .close { position: absolute; top: 16px; right: 16px; }

/* Admin panel */
.admin-panel {
  border-top: 1px solid var(--line);
  padding: 16px 24px;
  background: var(--surface);
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 24px;
}
.admin-panel h3 { font-family: var(--font-serif); font-size: 14px; margin-bottom: 8px; }
.admin-panel form { display: flex; flex-direction: column; gap: 8px; margin-bottom: 8px; }
.admin-panel ul { list-style: none; padding: 0; margin: 0; }
.admin-panel li { padding: 4px 0; font-size: 12px; border-bottom: 1px solid var(--line-soft); display: flex; justify-content: space-between; align-items: center; gap: 8px; }

/* Pagination */
.pagination {
  display: flex;
  justify-content: center;
  gap: 4px;
  margin: 24px 0;
}
.pagination button {
  border: 1px solid var(--ink);
  background: var(--surface);
  padding: 4px 10px;
  font-size: 12px;
  min-width: 32px;
}
.pagination button.active { font-weight: 700; border-bottom-width: 2px; }
.pagination button:disabled { color: var(--ink-faint); cursor: not-allowed; }

/* Error banner */
.error-banner {
  background: var(--surface);
  border: 1px solid var(--error);
  border-left-width: 3px;
  color: var(--ink);
  padding: 8px 12px;
  font-size: 12px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}
.error-banner button { border-color: var(--error); color: var(--error); padding: 2px 6px; font-size: 10px; }

/* Empty state */
.empty {
  text-align: center;
  padding: 48px 0;
  font-family: var(--font-serif);
  font-size: 14px;
  color: var(--ink-soft);
}

/* Auth views */
.auth-view {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: calc(100vh - 49px);
  padding: 24px;
}
.auth-card {
  background: var(--surface);
  border: 1px solid var(--line);
  padding: 32px;
  width: 320px;
}
.auth-card h2 { font-family: var(--font-serif); font-size: 20px; margin-bottom: 16px; }
.auth-card form { display: flex; flex-direction: column; gap: 12px; }
.auth-card input { width: 100%; }
.auth-card p { color: var(--error); font-size: 12px; margin: 0; }
.auth-card a { font-size: 12px; display: inline-block; margin-top: 8px; }
```

- [ ] **Step 2: Import global CSS in main.ts**

In `frontend/src/main.ts`, add the import at the top (before other imports):

```ts
import './styles/global.css'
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

- [ ] **Step 3: Verify dev server starts**

Run: `cd frontend && npm run dev`
Expected: Vite starts without CSS errors. Open http://localhost:5173 — page loads, styles applied (visible from spacing/fonts even before component rewrites).

- [ ] **Step 4: Commit**

```bash
git add frontend/src/styles/global.css frontend/src/main.ts
git commit -m "feat(frontend): add global CSS with 极简黑白 design tokens"
```

---

## Task 9: Restyle `TopBar` and `MarketTabs`

**Files:**
- Modify: `frontend/src/components/TopBar.vue`
- Modify: `frontend/src/components/MarketTabs.vue`

- [ ] **Step 1: Rewrite `TopBar.vue`**

Replace contents of `frontend/src/components/TopBar.vue`:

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

(Template is unchanged from current — class names now match global.css. No script logic changes.)

- [ ] **Step 2: Rewrite `MarketTabs.vue`**

Replace contents of `frontend/src/components/MarketTabs.vue`:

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

- [ ] **Step 3: Verify in browser**

Run: `cd frontend && npm run dev`
Open http://localhost:5173 — top bar should show serif title, underlined active tab, login link.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/components/TopBar.vue frontend/src/components/MarketTabs.vue
git commit -m "style(frontend): apply 极简黑白 to TopBar and MarketTabs"
```

---

## Task 10: Restyle `CategoryFilter` and `SearchBar`

**Files:**
- Modify: `frontend/src/components/CategoryFilter.vue`
- Modify: `frontend/src/components/SearchBar.vue`

- [ ] **Step 1: Rewrite `CategoryFilter.vue`**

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

- [ ] **Step 2: Wrap `SearchBar.vue` with `.search` class**

```vue
<template>
  <div class="search">
    <input :value="modelValue" @input="$emit('update:modelValue', ($event.target as HTMLInputElement).value)" placeholder="搜索..." />
  </div>
</template>
<script setup lang="ts">
defineProps<{ modelValue: string }>()
defineEmits<{ (e: 'update:modelValue', v: string): void }>()
</script>
```

- [ ] **Step 3: Verify in browser**

Open http://localhost:5173/skills — sidebar shows category list with ▣/□ markers, search input has bottom-border-only style.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/components/CategoryFilter.vue frontend/src/components/SearchBar.vue
git commit -m "style(frontend): apply 极简黑白 to CategoryFilter and SearchBar"
```

---

## Task 11: Restyle `ItemCard` and `ItemGrid`

**Files:**
- Modify: `frontend/src/components/ItemCard.vue`
- Modify: `frontend/src/components/ItemGrid.vue`

- [ ] **Step 1: Rewrite `ItemCard.vue` with minimal density**

```vue
<template>
  <div class="card" @click="$emit('open', item)">
    <h4>{{ item.name }}</h4>
    <div class="actions" v-if="authed" @click.stop>
      <select v-if="market === 'specs' || market === 'tools'" @change="$emit('categorize', { id: item.id, category: ($event.target as HTMLSelectElement).value })">
        <option value="">归类...</option>
        <option v-for="c in categories" :key="c.name" :selected="c.name === item.category">{{ c.name }}</option>
      </select>
      <button @click="$emit('delete', item.id)">删除</button>
    </div>
    <div class="meta">{{ item.category || '未分类' }}</div>
  </div>
</template>

<script setup lang="ts">
import type { Item } from '../api/markets'
defineProps<{ item: Item; market: string; authed: boolean; categories: { name: string }[] }>()
defineEmits<{ (e: 'open', item: Item): void; (e: 'categorize', p: { id: number; category: string }): void; (e: 'delete', id: number): void }>()
</script>
```

- [ ] **Step 2: Rewrite `ItemGrid.vue` with skeleton + empty states**

```vue
<template>
  <div v-if="loading" class="grid">
    <div v-for="i in 6" :key="i" class="card skeleton">&nbsp;</div>
  </div>
  <div v-else-if="items.length === 0" class="empty">暂无项目</div>
  <div v-else class="grid">
    <ItemCard v-for="item in items" :key="item.id" :item="item" :market="market" :authed="authed" :categories="categories" @open="$emit('open', item)" @categorize="$emit('categorize', $event)" @delete="$emit('delete', item.id)" />
  </div>
</template>

<script setup lang="ts">
import type { Item } from '../api/markets'
import ItemCard from './ItemCard.vue'
defineProps<{ items: Item[]; market: string; authed: boolean; categories: { name: string }[]; loading: boolean }>()
defineEmits<{ (e: 'open', item: Item): void; (e: 'categorize', p: { id: number; category: string }): void; (e: 'delete', id: number): void }>()
</script>
```

- [ ] **Step 3: Verify in browser**

Open http://localhost:5173/skills — cards render as 1px-bordered cells with serif name and uppercase category. With no data, shows "暂无项目".

- [ ] **Step 4: Commit**

```bash
git add frontend/src/components/ItemCard.vue frontend/src/components/ItemGrid.vue
git commit -m "style(frontend): minimal-density ItemCard + skeleton/empty ItemGrid"
```

---

## Task 12: Redesign `ItemDetail` drawer

**Files:**
- Modify: `frontend/src/views/ItemDetail.vue`

- [ ] **Step 1: Rewrite `ItemDetail.vue` with metadata-first layout**

```vue
<template>
  <div class="drawer" @click.self="$emit('close')">
    <div class="content">
      <button class="close" @click="$emit('close')">关闭</button>
      <h2>{{ item.name }}</h2>
      <p v-if="item.description" class="desc">{{ item.description }}</p>
      <div class="kv">
        <div><span class="k">类别</span><span>{{ item.category || '未分类' }}</span></div>
        <div><span class="k">来源</span><span>{{ sourceLabel }}</span></div>
        <div v-if="item.file_path"><span class="k">路径</span><span>{{ item.file_path }}</span></div>
        <div v-if="item.scanned_at"><span class="k">扫描于</span><span>{{ item.scanned_at }}</span></div>
        <div v-if="item.metadata?.version"><span class="k">版本</span><span>{{ item.metadata.version }}</span></div>
        <div v-if="item.metadata?.platform"><span class="k">平台</span><span>{{ item.metadata.platform }}</span></div>
      </div>
      <div v-if="item.metadata && Object.keys(item.metadata).length > 0" class="meta-block">元数据</div>
      <pre v-if="item.metadata && Object.keys(item.metadata).length > 0">{{ JSON.stringify(item.metadata, null, 2) }}</pre>
      <div class="links">
        <a v-if="item.repo_url" :href="item.repo_url" target="_blank">源码仓库 ↗</a>
        <a v-if="item.storage_path" :href="`/api/markets/${market}/items/${item.id}/download`">下载二进制 ↓</a>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Item } from '../api/markets'
const props = defineProps<{ item: Item; market: string }>()
defineEmits<{ (e: 'close'): void }>()
const sourceLabel = computed(() => props.item.storage_path ? '上传' : (props.item.repo_url ? 'github' : '—'))
</script>
```

Note: `Item` interface in `frontend/src/api/markets.ts` doesn't currently include `scanned_at`. Add it:

In `frontend/src/api/markets.ts`, update the `Item` interface:

```ts
export interface Item { id: number; name: string; description: string | null; category: string | null; repo_url: string | null; file_path: string | null; storage_path: string | null; metadata: Record<string, unknown> | null; scanned_at: string | null }
```

- [ ] **Step 2: Verify in browser**

Run: `cd frontend && npm run dev`. With some data (manually insert via backend or scan a real repo), click a card — drawer opens on right with serif title, description, key-value table, metadata pre block, links.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/views/ItemDetail.vue frontend/src/api/markets.ts
git commit -m "style(frontend): redesign ItemDetail drawer with metadata-first layout"
```

---

## Task 13: Restyle admin panel components

**Files:**
- Modify: `frontend/src/components/SourceManager.vue`
- Modify: `frontend/src/components/CategoryEditor.vue`
- Modify: `frontend/src/components/UploadToolDialog.vue`

- [ ] **Step 1: Rewrite `SourceManager.vue` with error list expansion**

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
        <span>{{ s.repo_url }} / {{ s.root_folder }}</span>
        <span>
          <button @click="$emit('scan', s.id)">扫描</button>
          <button @click="$emit('remove', s.id)">删除</button>
        </span>
      </li>
    </ul>
    <p v-if="lastScan">扫描 {{ lastScan.scanned }} · 新增 {{ lastScan.added }} · 更新 {{ lastScan.updated }} · 跳过 {{ lastScan.skipped }} · 错误 {{ lastScan.errors.length }}</p>
    <details v-if="lastScan && lastScan.errors.length" style="margin-top:8px;">
      <summary style="font-size:11px;cursor:pointer;">错误详情</summary>
      <ul style="margin-top:4px;">
        <li v-for="(e, i) in lastScan.errors" :key="i" style="font-size:10px;color:var(--ink-soft);">
          <code>{{ e.path }}</code> — {{ e.reason }}
        </li>
      </ul>
    </details>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import type { Source } from '../api/markets'
defineProps<{ sources: Source[]; lastScan: { scanned: number; added: number; updated: number; skipped: number; errors: { path: string; reason: string }[] } | null }>()
const emit = defineEmits<{ (e: 'add', repo: string, folder: string): void; (e: 'scan', id: number): void; (e: 'remove', id: number): void }>()
const repoUrl = ref(''), rootFolder = ref('')
function onAdd() { emit('add', repoUrl.value, rootFolder.value); repoUrl.value = ''; rootFolder.value = '' }
</script>
```

- [ ] **Step 2: Rewrite `CategoryEditor.vue`**

```vue
<template>
  <div class="cat-editor">
    <h3>类别管理</h3>
    <form @submit.prevent="onAdd"><input v-model="name" placeholder="新类别名" /><button>添加</button></form>
    <ul><li v-for="c in categories" :key="c.id"><span>{{ c.name }}</span></li></ul>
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

- [ ] **Step 3: Rewrite `UploadToolDialog.vue`**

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

- [ ] **Step 4: Verify in browser**

Login, click "+管理" — admin panel shows three bordered cards with serif headings and minimal forms. Scan triggers and result line displays counts; expandable error list works if errors exist.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/SourceManager.vue frontend/src/components/CategoryEditor.vue frontend/src/components/UploadToolDialog.vue
git commit -m "style(frontend): apply 极简黑白 to admin panel components"
```

---

## Task 14: Restyle `LoginView` and `RegisterView`

**Files:**
- Modify: `frontend/src/views/LoginView.vue`
- Modify: `frontend/src/views/RegisterView.vue`

- [ ] **Step 1: Rewrite `LoginView.vue`**

```vue
<template>
  <div class="auth-view">
    <div class="auth-card">
      <h2>登录</h2>
      <form @submit.prevent="onSubmit">
        <input v-model="username" placeholder="用户名" />
        <input v-model="password" type="password" placeholder="密码" />
        <button type="submit">登录</button>
        <p v-if="error">{{ error }}</p>
      </form>
      <RouterLink to="/register">注册</RouterLink>
    </div>
  </div>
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

- [ ] **Step 2: Rewrite `RegisterView.vue`**

```vue
<template>
  <div class="auth-view">
    <div class="auth-card">
      <h2>注册</h2>
      <form @submit.prevent="onSubmit">
        <input v-model="username" placeholder="用户名" />
        <input v-model="password" type="password" placeholder="密码（至少6位）" />
        <button type="submit">注册</button>
        <p v-if="error">{{ error }}</p>
      </form>
      <RouterLink to="/login">去登录</RouterLink>
    </div>
  </div>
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

- [ ] **Step 3: Verify in browser**

Open http://localhost:5173/login — centered bordered card with serif heading.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/views/LoginView.vue frontend/src/views/RegisterView.vue
git commit -m "style(frontend): apply 极简黑白 to Login and Register views"
```

---

## Task 15: Pagination store wiring and `MarketView` integration

**Files:**
- Modify: `frontend/src/stores/market.ts`
- Modify: `frontend/src/views/MarketView.vue`
- Modify: `frontend/src/api/markets.ts` (update ListResult type)
- Create: `frontend/src/components/Pagination.vue`

- [ ] **Step 1: Add `page` state to store**

In `frontend/src/stores/market.ts`, replace the store factory:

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
    const page = ref(1)
    const pageSize = ref(24)
    const total = ref(0)
    const loading = ref(false)
    const error = ref<string | null>(null)
    const lastScan = ref<{ scanned: number; added: number; updated: number; skipped: number; errors: { path: string; reason: string }[] } | null>(null)

    async function load() {
      loading.value = true
      error.value = null
      try {
        const [list, cats, srcs] = await Promise.all([
          api.list({ category: activeCategory.value, q: query.value || undefined, page: page.value, size: pageSize.value }),
          api.categories(),
          api.sources().catch(() => []),
        ])
        items.value = list.items; total.value = list.total
        categories.value = cats; sources.value = srcs
      } catch (e: any) {
        error.value = e.message
      } finally { loading.value = false }
    }
    function setCategory(c?: string) { activeCategory.value = c; page.value = 1; load() }
    function setQuery(q: string) { query.value = q; page.value = 1; load() }
    function setPage(p: number) { page.value = p; load() }

    async function categorize(id: number, category: string) { await api.categorize(id, category); await load() }
    async function remove(id: number) { await api.remove(id); await load() }
    async function addCategory(name: string) { await api.addCategory(name); await load() }
    async function addSource(repo_url: string, root_folder: string) { await api.addSource(repo_url, root_folder); await load() }
    async function scan(id: number) {
      try {
        lastScan.value = await api.scan(id)
        await load()
      } catch (e: any) {
        error.value = e.message
      }
    }
    async function removeSource(id: number) { await api.removeSource(id); await load() }
    async function uploadTool(form: FormData) { await api.uploadTool(form); await load() }

    return { items, categories, sources, activeCategory, query, page, pageSize, total, loading, error, lastScan, load, setCategory, setQuery, setPage, categorize, remove, addCategory, addSource, scan, removeSource, uploadTool }
  })
}
```

- [ ] **Step 2: Create `Pagination.vue`**

Create `frontend/src/components/Pagination.vue`:

```vue
<template>
  <div v-if="totalPages > 1" class="pagination">
    <button :disabled="page <= 1" @click="$emit('set', page - 1)">‹</button>
    <button v-for="p in pages" :key="p" :class="{ active: p === page }" @click="$emit('set', p)">{{ p }}</button>
    <button :disabled="page >= totalPages" @click="$emit('set', page + 1)">›</button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
const props = defineProps<{ page: number; total: number; pageSize: number }>()
defineEmits<{ (e: 'set', p: number): void }>()
const totalPages = computed(() => Math.max(1, Math.ceil(props.total / props.pageSize)))
const pages = computed(() => {
  const arr: number[] = []
  const start = Math.max(1, props.page - 2)
  const end = Math.min(totalPages.value, start + 4)
  for (let i = start; i <= end; i++) arr.push(i)
  return arr
})
</script>
```

- [ ] **Step 3: Rewrite `MarketView.vue` with pagination + error banner**

```vue
<template>
  <div class="market">
    <div v-if="store.error" class="error-banner">
      <span>{{ store.error }}</span>
      <button @click="store.error = null">关闭</button>
    </div>
    <div class="main">
      <aside>
        <CategoryFilter :categories="store.categories" :active="store.activeCategory" @select="store.setCategory" />
        <button v-if="auth.isAuthed()" @click="showAdmin = !showAdmin" style="margin-top:12px;width:100%;">+管理</button>
      </aside>
      <section>
        <SearchBar v-model="query" @update:modelValue="store.setQuery(query)" />
        <ItemGrid :items="store.items" :market="market" :authed="auth.isAuthed()" :categories="store.categories" :loading="store.loading" @open="onOpen" @categorize="onCategorize" @delete="store.remove" />
        <Pagination :page="store.page" :total="store.total" :pageSize="store.pageSize" @set="store.setPage" />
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
import Pagination from '../components/Pagination.vue'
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

- [ ] **Step 4: Verify in browser**

Open http://localhost:5173/skills — pagination appears at bottom when total > pageSize. Error banner shows on failed requests (can test by stopping backend).

- [ ] **Step 5: Run frontend tests**

Run: `cd frontend && npm test`
Expected: PASS (existing `market.test.ts` may need update if it references old store shape — check and fix).

- [ ] **Step 6: Commit**

```bash
git add frontend/src/stores/market.ts frontend/src/views/MarketView.vue frontend/src/components/Pagination.vue
git commit -m "feat(frontend): wire pagination and error banner into MarketView"
```

---

## Task 16: Final verification

**Files:** none (verification only)

- [ ] **Step 1: Run full backend test suite**

Run: `cd backend && npm test`
Expected: All tests PASS (36 original + new ones added in Tasks 1-5).

- [ ] **Step 2: Run frontend build**

Run: `cd frontend && npm run build`
Expected: build succeeds, no type errors.

- [ ] **Step 3: Run full build + start production server**

Run: `cd /Users/lpf2026/MyCode/board && npm run build && npm start`
Expected: server starts on port 3000.

- [ ] **Step 4: Smoke test in browser**

Open http://localhost:3000 and verify:
- Skills / Specs / Tools tabs switch correctly
- Category filter works
- Search works
- Pagination works (if enough data)
- Click a card → drawer opens with metadata-first layout
- Login → admin panel opens
- Add a source → scan → result counts display
- Upload a tool (on tools tab) → appears in grid → download works
- Invalid URL like `/unknown` → 404 from backend (or SPA route falls through to index.html, which is acceptable)

- [ ] **Step 5: Verify invalid market returns 404**

Run: `curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/api/markets/unknown/items`
Expected: `404`

- [ ] **Step 6: Stop server and commit any final fixes**

If any issues found in Steps 1-5, fix them and commit. Otherwise no commit needed.

---

## Spec Coverage Check

Spec section → tasks:
- 2.1 生产静态服务 → Task 7
- 2.2 market 参数校验 → Task 1
- 2.3 scan 响应字段 → Task 3 (impl) + Task 4 (test)
- 2.4 描述字段抽取 → Task 5
- 2.5 扫描错误透传 → Task 3 (scanner) + Task 13 (UI)
- 2.6 PATCH 接口小修 → Task 2
- 2.7 清理 → Task 6 (+ Task 5 removes # Title fallback)
- 3.1 全局 CSS → Task 8
- 3.2 组件改造 → Tasks 9-14
- 3.3 布局 → Task 15 (MarketView rewrite)
- 3.4 交互状态 → Task 11 (skeleton/empty) + Task 15 (error banner)
- 3.5 分页 → Task 15
- 5 测试与验收 → Task 16
