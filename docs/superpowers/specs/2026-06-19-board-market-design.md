# 信息看板（Board）设计文档

- **日期:** 2026-06-19
- **状态:** 已定稿，待实现
- **来源需求:** `require.md`

## 1. 概述

实现一个网页版的信息看板，包含三个市场：

1. **Skills 市场** — 按 skill 类型分类（作业类 / 业务类 / 工具类），分类来自 skill yaml 文件的 `metadata.category`。skill 来源为 GitHub 仓库，用户输入仓库地址 + 根文件夹，系统通过 GitHub API 在线检索并更新市场。
2. **Spec 市场** — 按 spec 的业务领域分类（通用 / 软件架构 / web 领域 / 协议领域，可自由扩展）。spec 来源同样为 GitHub 仓库，扫描后由用户在前端手动归类。
3. **小工具市场** — 包含工具二进制及对应源码网站，由用户上传二进制并提供源码仓库地址。

### 关键决策

| 维度 | 决策 |
|------|------|
| 前端 | Vue 3 + Vite + TypeScript |
| 后端 | Node.js + Fastify + TypeScript |
| 存储 | SQLite（better-sqlite3）+ 本地文件系统（上传二进制） |
| Git 扫描 | GitHub REST API 在线扫描（不 clone） |
| Git 凭证 | 仓库根目录 `key` 文件存放 GitHub token |
| Skill 分类 | 自动，读取 yaml `metadata.category` |
| Spec 分类 | 扫描后前端手动归类 |
| Spec 扫描文件类型 | 所有 `.md` 文件 |
| 用户与认证 | 多用户 + 简单认证（浏览公开，写操作需登录） |

## 2. 架构与项目结构

### 部署形态

Monorepo，包含 `frontend/`（Vue 3 + Vite SPA）与 `backend/`（Fastify + TypeScript）。生产环境下后端同时提供 JSON API 与构建后的 SPA 静态资源——单进程、单端口。SQLite 文件（`data/board.db`）与上传二进制（`data/uploads/`）存于磁盘。

```
board/
├── frontend/              # Vue 3 + Vite + TS
│   ├── src/
│   │   ├── views/         # market list, item detail, admin
│   │   ├── components/    # shared MarketGrid, CategoryFilter, SourceDialog
│   │   ├── composables/   # useMarket, useAuth, useGithub
│   │   ├── stores/        # pinia: auth, markets
│   │   └── api/           # typed API client
│   └── vite.config.ts
├── backend/               # Fastify + TS
│   ├── src/
│   │   ├── routes/        # /api/auth, /api/markets/:market/...
│   │   ├── markets/       # core: MarketEngine, providers, strategies
│   │   ├── services/      # github, storage, db
│   │   └── db/            # better-sqlite3 schema + migrations
│   └── data/              # board.db, uploads/ (gitignored)
├── key                    # GitHub token (gitignored, 启动时读取)
└── require.md
```

### 后端分层

`routes`（HTTP）→ `markets`（领域核心：engine + providers + strategies）→ `services`（github 客户端、文件存储、db）。路由层薄，所有逻辑位于市场核心与服务层。

### 市场核心抽象（方案 A）

`MarketEngine` 对 item 泛型化；三个市场各为一个 engine 实例，配置一个 `SourceProvider` 和一个 `CategoryStrategy`。这是整个设计的中心抽象。

## 3. 核心领域模型

三个边界清晰、接口明确的单元。

### `MarketEngine`

每个市场的协调器，负责列表、按类别筛选、搜索以及 CRUD 委派。无状态粘合层，启动时按市场配置。

```ts
interface MarketConfig<T> {
  name: 'skills' | 'specs' | 'tools'
  sourceProvider: SourceProvider<T>
  categoryStrategy: CategoryStrategy<T>
  itemFields: FieldDef[]   // 市场特有元数据（如 tools: platform）
}
```

### `SourceProvider<T>`

"item 如何进入市场"的可变点：

```ts
interface SourceProvider<T> {
  // 扫描 GitHub 仓库根文件夹；返回发现的原始 item
  scan(repoUrl: string, rootFolder: string): Promise<RawItem[]>
  // tools 专用：接收上传文件 + 元数据
  ingestUpload?(upload: UploadInput): Promise<RawItem>
}
```

- `GitHubScanner`（skills + specs 共用）：通过 GitHub API 列出仓库文件树，按文件类型过滤，获取文件内容。skills 解析 yaml 的 `metadata.category`；specs 仅读取 `.md` 文件（领域稍后手动指派）。
- `UploadProvider`（tools）：接收二进制，保存到 `data/uploads/`，返回引用存储路径 + 用户提供的源码仓库地址的原始 item。

### `CategoryStrategy<T>`

"分类方式"的可变点：

```ts
interface CategoryStrategy<T> {
  // 自动：从元数据推导（skills）；手动：返回 null 直到用户设置
  deriveCategory(raw: RawItem): string | null
  // 校验/规范化用户指派的类别（specs, tools）
  validateManual?(value: string): string
  // 允许的类别集合（specs 可扩展）
  allowedCategories(): string[]
}
```

- `AutoCategoryStrategy`（skills）：读取 `metadata.category`，校验属于 {作业类, 业务类, 工具类}。
- `ManualCategoryStrategy`（specs）：`deriveCategory` 返回 null；用户从 {通用, 软件架构, web 领域, 协议领域, …} 中指派——集合可编辑（存于 DB），自由扩展。
- `ManualCategoryStrategy`（tools）：同样的手动模式，独立的类别集合。

### 边界设计理由

每个单元都能清晰回答"做什么 / 怎么用 / 依赖什么"。engine 不知道 GitHub 或上传；provider 不知道类别；strategy 不知道存储。三者任一可替换而不影响其他。

## 4. 数据模型（SQLite）

统一的 `items` 表映射 engine 抽象（一个市场判别列 + JSON 存市场特有字段），辅以 users、可扩展类别、已注册来源表。

```sql
users(id, username UNIQUE, password_hash, role DEFAULT 'user', created_at)

sessions(id, user_id REFERENCES users, token, expires_at)  -- 认证会话

categories(id, market, name, sort_order, UNIQUE(market, name))
-- skills 种子: 作业类, 业务类, 工具类
-- specs 种子:  通用, 软件架构, web领域, 协议领域（用户可经 API 扩展）
-- tools:       用户自定义集合

sources(id, market, repo_url, root_folder, last_scanned_at, created_at,
        UNIQUE(market, repo_url, root_folder))
-- 已注册的 GitHub 仓库，用于重复扫描

items(
  id, market,              -- 'skills'|'specs'|'tools'
  name, description,
  category,               -- 指派前为 null（specs/tools 手动）
  source_type,             -- 'github'|'upload'
  repo_url,                -- GitHub 仓库（skills/specs）或源码链接（tools）
  file_path,               -- 仓库内路径，或上传文件名
  storage_path,            -- 上传二进制的本地磁盘路径；github 为 NULL
  content_ref,             -- git sha / 版本，用于重新获取与变更检测
  metadata,                -- JSON：市场特有（tools: {version,platform}; skills: 完整 yaml 元数据）
  source_id REFERENCES sources,  -- 可空（上传无）
  created_by REFERENCES users,
  scanned_at, created_at, updated_at
)
```

### 关键选择

- **统一 `items`** 匹配泛型 engine——一套查询层，易于扩展第 4 个市场。市场特有字段存于 `metadata` JSON。
- **`categories` 表**使 spec/tool 类别集自由扩展（需求明确要求 specs 可扩展），skills 集合也存于此以保持一致。
- **`sources` 表**记录已注册仓库，用户可重扫/刷新市场而无需重填 URL；`last_scanned_at` + `content_ref` 支持变更检测（跳过未变文件）。
- **`content_ref`**（git blob sha）让重扫能识别"已导入且未变"，避免重复。

## 5. API 设计

REST + JSON。浏览公开；变更路由需认证（cookie session）。所有市场路由以 `:market` ∈ {skills, specs, tools} 参数化——engine 据此分发。

```
Auth
  POST   /api/auth/register          {username, password}
  POST   /api/auth/login             → 设置 httpOnly session cookie
  POST   /api/auth/logout
  GET    /api/auth/me

浏览（公开）
  GET    /api/markets/:market/items?category=&q=&page=&size=
  GET    /api/markets/:market/items/:id
  GET    /api/markets/:market/categories

类别（认证；用于可扩展的 spec/tool 集合）
  POST   /api/markets/:market/categories        {name}

来源 — 已注册仓库（认证）
  GET    /api/markets/:market/sources
  POST   /api/markets/:market/sources           {repo_url, root_folder}
  POST   /api/markets/:market/sources/:id/scan  → 触发 GitHub 扫描
  DELETE /api/markets/:market/sources/:id

Items — 写（认证）
  PATCH  /api/markets/:market/items/:id         {category?, metadata?}   # 手动归类
  DELETE /api/markets/:market/items/:id
  POST   /api/markets/tools/items               (multipart: binary + {name,version,platform,source_repo_url})

工具二进制
  GET    /api/markets/tools/items/:id/download
```

### 扫描流程（skills/specs 市场核心）

1. `POST .../sources` 注册 `{repo_url, root_folder}` → 写入 `sources`。
2. `POST .../sources/:id/scan` 调用 `GitHubScanner`：
   - 从 `repo_url` 解析 `owner/repo` + 默认分支。
   - `GET /repos/{owner}/{repo}/git/trees/{branch}?recursive=1` → 一次调用列出整棵树。
   - 按扩展名过滤 `root_folder` 下的路径（skills: `.yaml`/`.yml`；specs: `.md`）。
   - 对每个匹配，按 sha 获取 blob（`GET /repos/{owner}/{repo}/git/blobs/{sha}`），解码，交给市场的类别策略。
   - 以 `(market, repo_url, file_path)` 为键 upsert 进 `items`；用 `content_ref`（sha）跳过未变项。
3. 响应：`{scanned, added, updated, skipped, errors[]}`。

### GitHub 客户端

启动时从 `key` 文件读取 token，发送 `Authorization: token <key>`，处理 403 限流 / 404 未找到，支持 `github.com` URL。

### 认证

httpOnly cookie session（签名）——简单、sameSite 防 CSRF、无需在 JS 中存 token。会话存于 `sessions` 表，支持吊销。密码用 bcrypt 哈希。注册开放。

## 6. 前端结构与 UI 布局

### 状态（Pinia）

`auth` store + `createMarketStore(name)` 工厂，三个市场共用（列表、筛选、分页、来源列表）——与后端 engine 复用一致。

### 视图

- `MarketView` — 主看板，按路由 `:market` 参数化（`/skills`、`/specs`、`/tools`）。
- `ItemDetail` — 抽屉展示完整元数据；tools 含下载 + 源码链接。
- `AdminView` — 来源管理、扫描触发、类别管理（需认证）。
- `Login` / `Register`。

### 组件

`MarketTabs`（顶部导航）、`CategoryFilter`（chips）、`ItemGrid`/`ItemCard`、`SearchBar`、`SourceManager`（注册仓库 + 扫描，展示上次扫描结果）、`UploadToolDialog`（仅 tools，multipart）、`CategoryEditor`（为可扩展市场添加类别）。

### UI 布局（标准看板模式）

```
┌─────────────────────────────────────────────┐
│  Board      [Skills] [Spec] [Tools]   🔍  👤 │  ← 顶栏 + 市场标签 + 认证
├──────────┬──────────────────────────────────┤
│ 类别筛选  │  ┌────┐ ┌────┐ ┌────┐ ┌────┐      │
│ ▣ 作业类  │  │card│ │card│ │card│ │card│      │
│ ▣ 业务类  │  └────┘ └────┘ └────┘ └────┘      │
│ ▣ 工具类  │  ┌────┐ ┌────┐ ...                │
│ [+管理]   │                                    │
└──────────┴──────────────────────────────────┘
```

- **卡片：** 名称、描述、类别徽章、来源链接，以及（认证后）编辑类别（手动市场）/ 删除。
- **点击卡片 → 详情抽屉：** 完整元数据；tools 展示下载 + 源码仓库链接。
- **`[+管理]`** 打开 `SourceManager`：注册 `{repo_url, root_folder}`、触发扫描、查看 `{added/updated/skipped}` 结果、管理类别。

### 认证 UX

未认证用户自由浏览；写操作（扫描、上传、编辑类别、删除、管理来源）弹出登录提示。

## 7. 错误处理

- **GitHub API：** 403（限流）→ `429` 带 `Retry-After`；404（仓库/分支）→ `400 {error: "仓库不存在或无权访问"}`；网络错误 → `502`。token 缺失 → `500` 并清晰记录服务端日志。
- **扫描韧性：** 单文件获取/解析失败被收集而非致命——扫描继续，错误以 `{path, reason}` 返回于 `errors[]`。部分成功是常态。
- **上传（tools）：** 强制最大体积，sanitize 文件名（防路径穿越），存储于 `data/uploads/<uuid>-<safe-name>`。
- **校验：** 每条路由 Fastify JSON-schema 校验 → `400` 带字段级错误。
- **认证：** `requireAuth` preHandler hook 守卫写路由 → 无 session 时 `401`。

## 8. 测试（统一 Vitest）

- **后端单元：** `GitHubScanner`（mock `octokit`/fetch——树过滤、扩展名匹配、blob 解码）、`AutoCategoryStrategy` 与 `ManualCategoryStrategy`（derive/validate）、`MarketEngine` upsert + 按 sha 去重逻辑。
- **后端集成：** 路由测试基于临时 SQLite 文件——完整扫描流程（stub GitHub 客户端）、上传 + 下载、认证门禁（无 session 返 401）。
- **前端单元：** `createMarketStore` 工厂、`useAuth`、关键组件（`ItemCard`、`SourceManager`、`UploadToolDialog`）。
- **E2E（可选）：** Playwright 覆盖 注册 → 登录 → 注册来源 → 扫描 → 归类。

## 9. 范围与非目标

- **范围内：** 三市场浏览/搜索/筛选；GitHub 在线扫描入库；skills 自动分类；specs/tools 手动归类；tools 二进制上传/下载；多用户简单认证；类别可扩展。
- **非目标（YAGNI）：** 实时协作、细粒度角色权限、GitLab/多平台支持、仓库 clone、自动定时扫描（首版仅手动触发）、富文本编辑。
