# 信息看板（Board）完善设计文档

- **日期:** 2026-06-23
- **状态:** 已定稿，待实现
- **基线:** `2026-06-19-board-market-design.md` 与 `2026-06-19-board-market.md`
- **范围:** 全面对齐 spec + UI 打磨；保守增量，不重构架构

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

### 2.2 market 参数校验

`routes/markets.ts` / `routes/categories.ts` / `routes/sources.ts` 入口处校验 `:market ∈ {skills, specs, tools}`，非法返 `404 { error: '未知市场' }`（当前会触发 500）。

提取共享 `validateMarket` hook 或 preHandler。

### 2.3 scan 响应字段

spec 第 5 节定义响应 `{scanned, added, updated, skipped, errors[]}`。当前缺 `scanned`。

补 `scanned = raws.length + errors.length`（即本次扫描匹配到的文件总数，含失败）。修改 `routes/sources.ts` 的 scan 响应：`GitHubScanner.scan` 返回 `{ items, errors }`，scan handler 计算 `scanned`。

### 2.4 描述字段抽取

`markets/providers/github-scanner.ts` 的 `parseMetadata` 改为返回 `{ metadata, description }`：

- **skills**（yaml）: 从 `doc.description` 或 `doc.metadata.description` 读取，写入 `RawItem.description`
- **specs**（md）: 跳过开头的 `#`/`##` 标题行与空行，取第一段正文行作为 `description`；若无正文则 `undefined`

name 字段保持现状（= 文件名去扩展名），不改为 H1 标题，避免 spec skill 文件无 H1 时退化为文件名之外的状态。

`scan` 中将 description 填入 RawItem。`MarketEngine.upsertMany` 的 insert/update 已支持 `description`，无需改动。

### 2.5 扫描错误透传

`GitHubScanner.scan` 当前 `catch {}` 吞掉单文件错误。改为：

```ts
async scan(repoUrl, rootFolder): Promise<{ items: RawItem[]; errors: { path: string; reason: string }[] }>
```

`routes/sources.ts` 透传 errors 数组到响应。前端 `SourceManager` 已有 `lastScan.errors.length` 展示位，补充展开列表（path + reason）。

### 2.6 PATCH 接口小修

`routes/markets.ts` 的 PATCH `/items/:id`：

- **skills**（AutoCategoryStrategy，无 `validateManual`）: 禁止手动改 category，请求带 `category` 时返 `400 { error: 'skills 不支持手动归类' }`
- **specs/tools**（ManualCategoryStrategy）: 调用 `validateManual`，非法返 400

当前可选链 `validateManual?.()` 跳过 skills 校验，导致 skills 可被手动设置 category，与 spec 不符。

### 2.7 清理

- 移除 `frontend/src/composables/useGithub.ts`（未使用）
- 移除 `GitHubScanner.parseMetadata` 中的 `# Title` 兜底（被 2.4 取代）

## 3. 前端 UI 系统（极简黑白）

### 3.1 样式架构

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
  --font-serif: Georgia, 'Times New Roman', serif;
  --font-sans: -apple-system, BlinkMacSystemFont, system-ui, sans-serif;
  --font-mono: ui-monospace, SFMono-Regular, Menlo, monospace;
}
```

全局重置：`* { box-sizing: border-box; }` `body { margin: 0; background: var(--bg); color: var(--ink); font-family: var(--font-sans); }`

红色 `#c00` 作为错误 banner 唯一彩色例外。

### 3.2 组件改造

| 组件 | 改造要点 |
|------|---------|
| `TopBar` | 顶栏：左 serif 标题「信息看板」+ 中 MarketTabs + 右用户区。底 1px 黑线分隔 |
| `MarketTabs` | 文字链 + active 加粗下划线，无背景 |
| `CategoryFilter` | 垂直列表，active 项左侧 ▣ 标记；类别名 serif |
| `SearchBar` | 无边框输入，仅底部 1px 黑线，聚焦时下划线加粗 |
| `ItemGrid` | CSS Grid `repeat(auto-fill, minmax(220px, 1fr))`，无 gap（卡片边框形成分割） |
| `ItemCard` | 1px 黑边框，padding 12px。serif 名称 + 底部 1px 线 + uppercase 字母间距类别。hover 背景轻微变暗 |
| `ItemDetail` | 右侧抽屉 380px，背景 `--bg`。serif 标题 + 描述 + 键值表（类别/来源/路径/扫描时间）+ 元数据 pre 块 + 源码/下载链 |
| `SourceManager` / `CategoryEditor` / `UploadToolDialog` | 同极简规范：1px 边框、无圆角、serif 标题、文字按钮（1px 边框） |
| `LoginView` / `RegisterView` | 居中卡片，1px 黑边框，serif 标题 |
| 分页组件（新增） | 底部 `‹ 1 2 3 ›`，1px 边框，active 加粗下划线 |

### 3.3 布局

- `MarketView`：顶栏 + 主区（左 200px 侧栏 `CategoryFilter` + 「+管理」按钮；右主区 `SearchBar` → `ItemGrid` → 分页）
- 管理面板保持当前 in-page 展开式（`showAdmin` toggle）
- 详情抽屉浮于右侧，遮罩半透明

### 3.4 交互状态

- **loading**: grid 显示 6 个骨架卡片（虚线边框 + 高度占位）
- **error**: 顶部 1px 红线 banner，文字 `--ink`，可关闭
- **empty**: grid 居中显示「暂无项目」serif 文字
- **scan 结果**: `SourceManager` 内联展示 `新增/更新/跳过/错误` 计数；errors 可展开为 `{path, reason}` 列表

### 3.5 分页

`createMarketStore` 增加 `page` / `pageSize` / `total` 状态（`total` 已有）。`load()` 把 `page` 传给 API。`MarketView` 底部渲染分页组件，切换页码触发 `load()`。

`ItemCard` 删除按钮、归类 select 等已有交互保持，仅做样式改造。

## 4. API/数据小幅修正

- `GET /api/markets/:market/items` 响应已含 `total`，前端补分页即可，无需改 API
- `POST .../sources/:id/scan` 响应补 `scanned` 字段（见 2.3）
- `PATCH .../items/:id` 行为修正（见 2.6）
- 其余 API 不变

## 5. 测试与验收

后端已有 36 个测试。本次完善需补充：

- `test/sources.routes.test.ts`: scan 响应含 `scanned` 字段
- `test/github-scanner.test.ts`: scan 返回 errors 数组（mock 单文件失败）
- `test/markets.routes.test.ts`: PATCH skills 拒绝手动 category；invalid market 返 404
- `test/markets.routes.test.ts` 或新文件: 描述字段抽取（skills yaml / specs md）

前端不补测试（YAGNI，见第 6 节）。

验收：
- `cd backend && npm test` 全过
- `npm run build`（根目录）产出 `frontend/dist` + `backend/dist`
- `node backend/dist/index.js` 启动后访问 `/` 返回前端 SPA
- 浏览器中三市场浏览、筛选、搜索、分页、详情抽屉、来源管理、扫描、上传、登录/注册全流程可用
- 视觉一致：极简黑白、衬线标题、1px 边框、无圆角

## 6. 不做的事（YAGNI 边界）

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

## 7. 实施顺序建议

1. 后端对齐项（2.1–2.7）—— 改动小、可独立验证
2. 全局 CSS + tokens（3.1）
3. 组件改造（3.2）—— 按 TopBar → MarketTabs → 布局 → 卡片 → 抽屉 → 管理 → 登录/注册 顺序
4. 分页（3.5）
5. 交互状态（3.4）
6. 验收
