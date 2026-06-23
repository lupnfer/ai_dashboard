# 信息看板（Board）完善设计文档

- **日期:** 2026-06-23（2026-06-24 补充后续需求）
- **状态:** 已实现
- **基线:** `2026-06-19-board-market-design.md` 与 `2026-06-19-board-market.md`
- **范围:** 全面对齐 spec + UI 打磨 + 后续补充需求；保守增量，不重构架构

## 1. 背景与目标

现有实现已覆盖三市场 API、扫描、上传下载、认证，36 个后端测试全过。但与 spec 仍有若干偏差，且前端几乎无样式。本次完善目标：

- 逐项修复实现与 spec 不一致之处
- 前端引入极简黑白 UI 系统
- 不引入新架构、不扩大范围

视觉决策（来自 brainstorming）：
- 整体风格：极简黑白（衬线标题 + 1px 黑边框 + 大量留白）
- 卡片密度：仅名称 + 类别
- 详情抽屉：元数据优先（键值表 + 元数据预览）

## 2. 后端对齐 spec 项

不动既有架构（`MarketEngine` / `SourceProvider` / `CategoryStrategy` 抽象保持不变），逐项修复：

### 2.1 生产静态服务

`backend/src/index.ts` 注册 `@fastify/static`，指向 `frontend/dist`，作为 SPA fallback。dev 模式仍走 vite proxy（`/api → localhost:3000`）。

根目录新增 `package.json`：
- `scripts.build`: `npm --prefix frontend run build && npm --prefix backend run build`
- `scripts.start`: `node backend/dist/index.js`
- `scripts.dev`: 并行启动前后端 dev（可选）

后端 build 脚本 `tsc && cp src/db/schema.sql dist/db/schema.sql`（tsc 不拷贝非 TS 资产）。

### 2.2 market 参数校验

`routes/markets.ts` / `routes/categories.ts` / `routes/sources.ts` 入口处校验 `:market ∈ {skills, specs, tools}`，非法返 `404 { error: '未知市场' }`。

提取共享 `validateMarket` preHandler hook（`routes/validate-market.ts`）。

### 2.3 scan 响应字段

spec 第 5 节定义响应 `{scanned, added, updated, skipped, errors[]}`。

`scanned = items.length + errors.length`（本次扫描匹配到的文件总数，含失败）。`GitHubScanner.scan` 返回 `{ items, errors, rateLimited }`，scan handler 计算 `scanned` 并透传 `rateLimited`。

### 2.4 描述字段抽取

`markets/providers/github-scanner.ts` 的 `parse` 方法返回 `{ metadata, description }`：

- **skills**（yaml）: 从 `doc.description` 或 `doc.metadata.description` 读取
- **specs**（md 无 frontmatter）: 跳过开头的 `#`/`##` 标题行与空行，取第一段正文行作为 `description`
- **SKILL.md**（md 有 frontmatter）: 解析 `---` 之间的 YAML frontmatter 作为 metadata，`description` 取 frontmatter 的 `description` 字段

name 字段：yaml/yml 去扩展名；`SKILL.md` 用父目录名（`skills/foo/SKILL.md` → `foo`）。

### 2.5 扫描错误透传 + 限流早退

`GitHubScanner.scan` 收集单文件错误到 `errors[]`（`{ path, reason }`），不吞掉。

遇到 GitHub API 限流（403 + rateLimited 标记）时**早退**——不再继续请求后续 blob（都会失败），返回 `{ items, errors, rateLimited: true }`。前端显示限流警告。

### 2.6 PATCH 接口修正

`routes/markets.ts` 的 PATCH `/items/:id`：

- 通过 `!cfg.categoryStrategy.validateManual` 判断是否为自动归类市场（skills）。自动归类市场禁止手动改 category，返 `400 { error: '${market} 不支持手动归类' }`
- 手动归类市场（specs/tools）调用 `validateManual`，非法返 400

### 2.7 清理

- 移除 `frontend/src/composables/useGithub.ts`（未使用）
- `GitHubScanner.parseMetadata` 重命名为 `parse`，返回 `{ metadata, description }`

## 3. 类别 key 映射（英文 → 中文）

### 3.1 问题

skill yaml / SKILL.md frontmatter 的 `metadata.category` 可能是英文（如 `work`），但前端要显示中文（`作业类`）。原 `AutoCategoryStrategy` 直接拿 yaml 值匹配 `categories` 表中文名，英文值匹配不上 → 类别为空。

### 3.2 方案

**DB**：`categories` 表加 `key TEXT` 列（可空）+ 部分唯一索引 `UNIQUE(market, key) WHERE key IS NOT NULL`。

**迁移**（幂等）：
- `PRAGMA table_info` 检查 `key` 列是否存在，不存在则 `ALTER TABLE ADD COLUMN`（在 `schema.sql` 之前执行，因为 schema 含引用 `key` 的索引）
- `INSERT OR IGNORE` 种子类别（跳过已存在）
- `UPDATE ... SET key = ? WHERE name = ? AND key IS NULL` 回填已有种子的 key

**种子**：
- skills: `work → 作业类`、`business → 业务类`、`tool → 工具类`
- specs: 通用 / 软件架构 / web领域 / 协议领域（无 key）
- tools: 空（用户自定义）

**匹配**（`AutoCategoryStrategy`）：接收 `resolver: (value: string) => string | null`，先按 `key` 匹配再按 `name` 匹配（兼容 yaml 写中文的情况）。resolver 由 registry 注入，查询 DB。

**API**：
- `GET /categories` 返回 `key` 字段
- `POST /categories` 接受可选 `key`
- `PATCH /categories/:id` 编辑 `name` 和/或 `key`（重复返 409）
- `DELETE /categories/:id` 删除类别，使用该类别的 items 的 `category` 置 NULL

## 4. SKILL.md 支持

### 4.1 问题

`anthropics/skills` 等仓库用 `SKILL.md` 文件（带 YAML frontmatter）定义 skill，不是 `.yaml` 文件。原 scanner 只配 `.yaml`/`.yml`，扫不到。

### 4.2 方案

skills 市场 scanner 匹配 `['.yaml', '.yml', 'SKILL.md']`。

- `parse()` 对 `.md` 文件先尝试解析 frontmatter（`^---\n...\n---`），有则取 frontmatter 作为 metadata + description
- 无 frontmatter 的 `.md`（specs 场景）退回到「第一个非标题行」逻辑
- `deriveName()`：`SKILL.md` 用父目录名，其他文件去扩展名

## 5. URL 与 root_folder 容错

### 5.1 URL 子路径解析

`parseRepoUrl` 现在从 `https://github.com/owner/repo/tree/main/skills` 这类 URL 中提取 `subpath = 'skills'`。当用户没填 root_folder 时，subpath 作为默认根目录。

### 5.2 root_folder 规范化

trim 空白 + 去首尾斜杠。`/skills/`、` skills `、`skills` 都归一化为 `skills`。

## 6. 前端 UI 系统（极简黑白）

### 6.1 样式架构

单个全局样式文件 `frontend/src/styles/global.css`，在 `main.ts` 顶部引入。不引入 scoped CSS、不引入 UI 库。design tokens 用 CSS 变量：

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
```

全局重置：`* { box-sizing: border-box; }` `body { margin: 0; background: var(--bg); color: var(--ink); font-family: var(--font-sans); }`

红色 `#c00000` 作为错误 banner / 删除按钮唯一彩色例外。

### 6.2 组件改造

| 组件 | 改造要点 |
|------|---------|
| `TopBar` | 顶栏：左 serif 标题「信息看板」+ 中 MarketTabs + 右用户区。底 1px 黑线分隔 |
| `MarketTabs` | 文字链 + active 加粗下划线，无背景 |
| `CategoryFilter` | 垂直列表，active 项左侧 ▣ 标记；顶部「全部」、底部「未分类」选项，用 `border-top` 分隔 |
| `SearchBar` | 无边框输入，仅底部 1px 黑线，聚焦时下划线加粗 |
| `ItemGrid` | CSS Grid `repeat(auto-fill, minmax(220px, 1fr))`，无 gap（卡片边框形成分割） |
| `ItemCard` | 1px 黑边框，padding 12px。serif 名称 + 底部 1px 线 + uppercase 字母间距类别。hover 背景轻微变暗 |
| `ItemDetail` | 右侧抽屉 380px，背景 `--bg`。serif 标题 + 描述 + 键值表（类别/来源/路径/扫描时间/版本/平台）+ 元数据 pre 块 + 源码/下载链 |
| `SourceManager` | 1px 边框、serif 标题。扫描中按钮显示「扫描中...」并禁用，下方提示「正在从 GitHub 拉取文件」；结果行显示计数，errors 可展开 |
| `CategoryEditor` | 列表显示 `中文名 /key`；每项有「编辑」「删除」按钮；编辑弹窗改 name + key；删除有 confirm 提示 |
| `UploadToolDialog` | 表单含类别 `<select>` 下拉（从已有类别选）；1px 边框、无圆角 |
| `LoginView` / `RegisterView` | 居中卡片，1px 黑边框，serif 标题 |
| `Pagination`（新增） | 底部 `‹ 1 2 3 ›`，1px 边框，active 加粗下划线 |

### 6.3 布局

- `App.vue` 的 `<RouterView>` 加 `:key="$route.params.market"`，切换市场时 MarketView 重新挂载（store 重新创建），避免上一个市场的数据残留
- `MarketView`：顶栏 + 主区（左 200px 侧栏 `CategoryFilter` + 「+管理」按钮；右主区 `SearchBar` → `ItemGrid` → 分页）
- 管理面板保持 in-page 展开式（`showAdmin` toggle）
- tools 市场管理面板**不显示** `SourceManager`（tools 不用 GitHub 扫描），只显示 `CategoryEditor` + `UploadToolDialog`
- 详情抽屉浮于右侧，遮罩半透明

### 6.4 交互状态

- **loading**: grid 显示 6 个骨架卡片（虚线边框 + 高度占位）
- **scanning**: 扫描中按钮变「扫描中...」并禁用，下方显示提示文字
- **error**: 顶部 1px 红线 banner，文字 `--ink`，可关闭
- **empty**: grid 居中显示「暂无项目」serif 文字
- **rateLimited**: 扫描结果下方红色提示「⚠ GitHub API 限流」，建议配置 token
- **scan 结果**: `SourceManager` 内联展示 `扫描/新增/更新/错误` 计数（无「跳过」）；errors 可展开为 `{path, reason}` 列表

### 6.5 分页

`createMarketStore` 增加 `page` / `pageSize` / `total` / `scanning` / `error` 状态。`load()` 把 `page` 传给 API。`setCategory`/`setQuery` 重置 page 到 1。`scan()` 成功后重置 `activeCategory` 并重新 `load()`（避免新扫到的 null 类别项被当前筛选隐藏）。

`MarketView` 底部渲染 `Pagination` 组件，切换页码触发 `load()`。

### 6.6 API client 修正

`api.list` 构建查询字符串时**条件加入参数**——只在 `category`/`q` 有值时才 set，避免 `URLSearchParams` 把 `undefined` 转成字面字符串 `"undefined"` 导致后端按 `category = 'undefined'` 过滤。

## 7. 未分类筛选

### 7.1 问题

扫到的 skill/spec 如果 yaml/frontmatter 没有 `metadata.category`，类别为 null。用户需要能筛选出这些未分类的项，以便手动归类。

### 7.2 方案

**后端**：`engine.ts` 的 `list` 方法识别哨兵值 `category === '__none__'` → `category IS NULL`。

**前端**：`CategoryFilter` 底部加「未分类」选项，点击设 `activeCategory = '__none__'`。顶部加「全部」选项清除筛选。

## 8. 类别管理（增删改）

### 8.1 问题

原 `CategoryEditor` 只能添加类别，不能编辑或删除。用户需要编辑现有类别的 key（补上映射），或删除不再使用的类别。

### 8.2 方案

**后端**：
- `PATCH /categories/:id` 编辑 `name` 和/或 `key`，重复返 409
- `DELETE /categories/:id` 删除类别；使用该类别的 items 的 `category` 置 NULL（变为未分类）

**前端**：`CategoryEditor` 每项有「编辑」「删除」按钮：
- 编辑：弹窗修改 name + key，只发送变更字段
- 删除：`confirm` 确认（提示「使用该类别的项目将变为未分类」）

## 9. tools 市场上传带类别

### 9.1 问题

tools 上传时没有类别选择，上传后类别为空，需要额外手动归类。

### 9.2 方案

`UploadToolDialog` 加 `<select>` 下拉，选项来自 `store.categories`。上传时把选中的 `category` 加入 FormData。

后端上传路由读 `fields.category`，用 `validateManual` 校验（必须是已存在的 tools 类别），非法返 400。校验通过后写入 `items.category`。

**multipart 解析修正**：原来 `req.file()` + `req.parts()` 组合不可靠（`req.file()` 消费文件后 `req.parts()` 拿不到后面的字段）。改为单次 `req.parts()` 循环同时处理 file 和 field。

## 10. 数据模型变更汇总

`categories` 表新增 `key TEXT` 列 + 部分唯一索引：

```sql
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  market TEXT NOT NULL,
  name TEXT NOT NULL,
  key TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  UNIQUE(market, name)
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_categories_key ON categories(market, key) WHERE key IS NOT NULL;
```

`items` 表不变。`ScanResult` 类型加 `rateLimited?: boolean`。

## 11. API 变更汇总

| 端点 | 变更 |
|------|------|
| `GET /api/markets/:market/categories` | 响应加 `key` 字段 |
| `POST /api/markets/:market/categories` | 接受可选 `key` |
| `PATCH /api/markets/:market/categories/:id` | 新增，编辑 name/key |
| `DELETE /api/markets/:market/categories/:id` | 新增，删除类别（items.category 置 NULL） |
| `POST /api/markets/:market/sources/:id/scan` | 响应加 `scanned` + `rateLimited` 字段 |
| `PATCH /api/markets/:market/items/:id` | skills 拒绝手动 category（通过 strategy 判断） |
| `POST /api/markets/tools/items` | 接受 `category` 字段，用 `validateManual` 校验 |
| `GET /api/markets/:market/items` | 支持 `category=__none__` 筛选未分类 |

## 12. 测试与验收

后端测试从 36 增至 60 个，覆盖：
- market 参数校验 404
- PATCH skills 拒绝手动 category
- scanner 返回 `{ items, errors }` + 限流早退
- scan 响应 `scanned` 字段 + errors[] 透传
- 描述字段抽取（yaml / md frontmatter / md 无 frontmatter）
- SKILL.md 解析（frontmatter + 父目录名）
- root_folder 规范化 + URL subpath 回退
- 类别 key 映射（resolve by key OR name）
- 类别增删改（POST/PATCH/DELETE）
- tools 上传带类别 + 非法类别拒绝
- 未分类筛选（`__none__` → `category IS NULL`）

验收：
- `cd backend && npm test` 全过（60 测试）
- `npm run build`（根目录）产出 `frontend/dist` + `backend/dist`
- `node backend/dist/index.js` 启动后访问 `/` 返回前端 SPA
- 浏览器中三市场浏览/搜索/筛选/分页/详情抽屉/来源管理/扫描/上传/登录/注册全流程可用
- 视觉一致：极简黑白、衬线标题、1px 边框、无圆角

## 13. 不做的事（YAGNI 边界）

1. 不引入 CSS 框架 / UI 库（Tailwind、Element Plus 等）
2. 不引入 scoped CSS、CSS Modules、CSS-in-JS
3. 不做暗色模式 / 主题切换
4. 不做国际化（中文硬编码）
5. 不做 markdown 渲染（specs 抽屉只展示元数据 + 文件路径）
6. 不拆管理面板为独立路由（保持 in-page 展开式）
7. 不重构 store 工厂、API client 结构
8. 不补前端组件测试、E2E
9. 不引入 toast / 错误边界框架
10. 不做实时刷新、WebSocket、定时扫描
11. 不动已稳定的领域核心抽象

## 14. 实施顺序

1. 后端对齐项（§2）—— 改动小、可独立验证
2. 类别 key 映射（§3）
3. SKILL.md 支持（§4）
4. URL 与 root_folder 容错（§5）
5. 全局 CSS + tokens（§6.1）
6. 组件改造（§6.2）—— 按 TopBar → MarketTabs → 布局 → 卡片 → 抽屉 → 管理 → 登录/注册 顺序
7. 未分类筛选（§7）
8. 类别增删改（§8）
9. tools 上传带类别（§9）
10. 验收（§12）
