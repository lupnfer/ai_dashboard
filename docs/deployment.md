# Board 部署与运维指南

## 1. 环境要求

| 依赖 | 版本 |
|------|------|
| Node.js | ≥ 18（用了原生 `fetch`、ESM） |
| npm | ≥ 8 |
| 操作系统 | macOS / Linux（build 脚本用了 `cp`） |
| 磁盘 | SQLite 文件 + 上传二进制，按需预留 |

GitHub token 仅扫描 skills/specs 市场时需要（tools 市场上传不需要）。

## 2. 目录结构

```
board/
├── backend/
│   ├── src/                 # TypeScript 源码
│   ├── dist/                # 构建产物（gitignored）
│   ├── data/                # 开发模式下的 SQLite + 上传（gitignored）
│   └── package.json
├── frontend/
│   ├── src/
│   ├── dist/                # 构建产物（gitignored）
│   └── package.json
├── docs/
├── key                      # GitHub token 文件（gitignored）
├── data/                    # 生产模式从根目录启动时的 DB（gitignored）
├── package.json             # 根 workspace 脚本
└── require.md
```

## 3. 配置

### 3.1 GitHub Token

扫描 skills/specs 市场需要 GitHub Personal Access Token（classic 或 fine-grained 均可，只需 `public_repo` 读权限即可，因为只读公开仓库）。

两种方式（环境变量优先）：

**方式 A：环境变量**
```bash
export GITHUB_TOKEN=ghp_xxxxxxxxxxxxxxxxxxxx
```

**方式 B：`key` 文件（仓库根目录）**
```bash
echo 'ghp_xxxxxxxxxxxxxxxxxxxx' > /opt/board/key
chmod 600 /opt/board/key
```

`key` 文件已在 `.gitignore` 中，不会被提交。后端启动时由 `backend/src/config.ts` 读取。

### 3.2 端口

默认监听 `0.0.0.0:3000`。修改方式：编辑 `backend/src/index.ts` 的 `app.listen({ port: 3000 })`，或用反代（见第 6 节）。

### 3.3 数据存储

- **SQLite 数据库**：`data/board.db`（路径相对于启动进程的 cwd）。从 `backend/` 启动 → `backend/data/board.db`；从根目录启动 → `data/board.db`。WAL 模式，会生成 `board.db-wal` 和 `board.db-shm`。
- **上传文件**：`data/uploads/<uuid>-<safe-name>`。tools 市场上传的二进制存于此。
- **迁移**：启动时自动执行 `runMigrations`，幂等（`CREATE TABLE IF NOT EXISTS` + `INSERT OR IGNORE` 种子类别）。

## 4. 开发模式

两个终端，前后端独立热重载：

```bash
# 终端 1 — 后端（端口 3000）
cd backend
npm install
npm run dev
# → tsx watch src/index.ts，监听 0.0.0.0:3000

# 终端 2 — 前端（端口 5173，代理 /api → 3000）
cd frontend
npm install
npm run dev
# → vite，监听 5173，/api 请求转发到 3000
```

浏览器打开 **http://localhost:5173**。前端通过 vite proxy 调后端 API，cookie 在 `localhost` 下生效。

或用根目录脚本：

```bash
npm run dev:backend &   # 或单独开终端
npm run dev:frontend
```

## 5. 部署到 Linux 服务器

**重要**：`better-sqlite3` 有原生绑定，macOS 编译的不能直接拷到 Linux。必须在服务器上重新 `npm install`。

两种部署方式：**发布包**（推荐，不用在服务器装 git）或 **git clone**。

### 5.1 服务器准备

SSH 到服务器，装 Node.js ≥18：

```bash
# Ubuntu/Debian
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# 或用 nvm（推荐，免 sudo）
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
source ~/.bashrc
nvm install 20
```

装 PM2（进程守护）：
```bash
sudo npm install -g pm2
```

### 5.2 方式 A：发布包部署（推荐）

不用在服务器装 git，本地打包后 scp 上传。

**本地打包**：
```bash
cd /Users/lpf2026/MyCode/board
./scripts/pack.sh v1.0.0
# 产出 dist/board-v1.0.0.tar.gz（约 136K，含源码不含 node_modules）
```

**上传到服务器**：
```bash
scp dist/board-v1.0.0.tar.gz user@server:/opt/
```

**服务器上解压 + 安装**：
```bash
cd /opt
tar xzf board-v1.0.0.tar.gz
cd board-v1.0.0
./scripts/install.sh
# → 自动 npm install（backend + frontend）+ npm run build
```

**启动**：
```bash
# 配 GitHub token（扫描 skills/specs 需要，不扫描可跳过）
echo 'ghp_你的token' > key && chmod 600 key

# 前台跑（测试）
node backend/dist/index.js

# 或 PM2 守护
pm2 start backend/dist/index.js --name board
pm2 save && pm2 startup
```

### 5.3 方式 B：git clone 部署

服务器上装 git，直接 clone 仓库。

先在本地把代码推到远程仓库：
```bash
cd /Users/lpf2026/MyCode/board
git remote add origin <你的仓库地址>
git push -u origin main
```

服务器上 clone + 构建：
```bash
cd /opt
git clone <你的仓库地址> board
cd board
npm --prefix backend install
npm --prefix frontend install
npm run build
```

私钥仓库用 SSH key 或 deploy token。不想推远程也可以用 `rsync` 直接传目录（见 5.6）。

### 5.4 配置 GitHub token

```bash
echo 'ghp_你的token' > /opt/board/key
chmod 600 /opt/board/key
```

不扫描 GitHub 仓库（只用 tools 上传）可跳过。

### 5.5 用 PM2 启动

```bash
cd /opt/board
pm2 start backend/dist/index.js --name board
pm2 save
pm2 startup    # 按提示执行返回的 sudo 命令，开机自启
```

验证：
```bash
curl http://localhost:3000/api/health
# {"status":"ok"}
```

查看日志：
```bash
pm2 logs board
```

### 5.6 Nginx 反代（上 80/443 端口）

适用于发布包和 git clone 两种方式。

```bash
sudo apt install -y nginx
```

创建 `/etc/nginx/sites-available/board`：
```nginx
server {
    listen 80;
    server_name board.example.com;

    client_max_body_size 100M;   # 匹配后端 100MB 上传上限

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

启用 + 重载：
```bash
sudo ln -s /etc/nginx/sites-available/board /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

上 HTTPS（用 certbot）：
```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d board.example.com
```

### 5.7 备选：rsync 传目录（不用 git 远程）

```bash
# 本地执行，把代码传到服务器（排除 node_modules / dist / data）
rsync -avz --exclude='node_modules' --exclude='dist' --exclude='data' --exclude='.git' \
  /Users/lpf2026/MyCode/board/ user@server:/opt/board/
```

然后在服务器上执行 5.3-5.5。

## 6. 本地生产模式（快速验证）

```bash
cd /Users/lpf2026/MyCode/board
npm run build
node backend/dist/index.js
# → http://localhost:3000
```

单进程、单端口 3000：
- `/api/*` → Fastify JSON API
- `/` 及非 `/api/*` 路径 → `frontend/dist/index.html`（SPA fallback）
- `/api/markets/tools/items/:id/download` → 二进制下载

## 7. 用 systemd 守护（替代 PM2）

`/etc/systemd/system/board.service`：
```ini
[Unit]
Description=Board
After=network.target

[Service]
Type=simple
User=board
WorkingDirectory=/opt/board
Environment=GITHUB_TOKEN=ghp_xxx
ExecStart=/usr/bin/node backend/dist/index.js
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl enable --now board
sudo systemctl status board
journalctl -u board -f    # 查看日志
```

## 8. 首次使用流程

1. **部署**：按第 5 节构建 + 启动。
2. **注册管理员**：浏览器打开站点 → 点「登录」→ 「注册」→ 创建第一个用户（注册开放，无角色区分；写操作需登录）。
3. **配置 GitHub token**（扫描 skills/specs 需要）：写 `key` 文件或设 `GITHUB_TOKEN` 环境变量，重启服务。
4. **添加来源并扫描**：
   - 登录后切到「Skills 市场」→ 点「+管理」
   - 填 GitHub 仓库地址（如 `https://github.com/anthropics/skills`）+ 根文件夹（如 `skills`）
   - 点「扫描」→ 看到 `{scanned, added, updated, errors[]}` 计数
5. **归类（specs/tools）**：specs 扫描后类别为空，在卡片上用下拉手动归类；tools 上传时从下拉选类别。

## 9. 日常运维

### 9.1 更新代码

```bash
cd /opt/board
git pull
npm --prefix backend install      # 依赖变了才需要
npm run build
pm2 restart board                 # 或 systemctl restart board
```

迁移自动跑，schema 是幂等的。

### 9.2 备份

```bash
# SQLite 在线备份（WAL 模式下用 .backup 更安全）
sqlite3 data/board.db ".backup '/backup/board-$(date +%F).db'"

# 上传文件
cp -r data/uploads /backup/uploads-$(date +%F)
```

或直接停服后 `cp data/board.db /backup/`。

### 9.3 查看日志

- PM2：`pm2 logs board`
- systemd：`journalctl -u board -f`
- 直接启动：stdout/stderr

### 9.4 重置数据

```bash
# 停服后删除数据目录
rm -rf data/
# 重启 → 自动重建空 DB + 种子类别
```

## 10. 健康检查

```bash
curl -s http://localhost:3000/api/health
# 期望: {"status":"ok"}
```

可接入监控（uptime kuma、prometheus blackbox exporter 等）。

## 11. 故障排查

| 现象 | 排查 |
|------|------|
| 扫描返 500 / token 缺失 | 检查 `key` 文件或 `GITHUB_TOKEN` 环境变量；后端日志会有 `token 缺失` 字样 |
| 扫描返 429 | GitHub API 限流，响应头含 `Retry-After`；等几分钟或换 token |
| 扫描返 400「仓库不存在或无权访问」 | URL 格式不对（仅支持 `github.com`），或仓库私有且 token 无权限 |
| 扫描 0 项 | 检查根文件夹是否匹配仓库内路径；SKILL.md 会被自动识别，yaml/yml 也会 |
| 上传 413 | Nginx/反代的 `client_max_body_size` 小于 100MB |
| 前端 404 | 生产模式未构建前端，或 `frontend/dist` 路径不对（后端用 `__dirname/../../frontend/dist` 定位） |
| 启动崩溃 `ENOENT schema.sql` | `backend/dist/db/schema.sql` 缺失，重新 `npm run build` |
| `better-sqlite3` 报 GLIBC / node-gyp 错误 | 服务器 Node 版本与编译时不一致，或跨平台拷贝了 node_modules。在服务器上重新 `npm install` |
| `data/` 目录在根目录而非 `backend/` | 正常现象——DB 路径相对于启动 cwd。生产用 systemd/PM2 时设 `WorkingDirectory` 控制位置 |

## 12. 安全注意事项

- **注册开放**：任何人都可注册。如需限制，在 `backend/src/routes/auth.ts` 的 `/register` 加邀请码或关闭路由。
- **cookie**：httpOnly、sameSite=lax、未设 Secure。上 HTTPS 后应在 `auth.ts` 的 `setCookie` 加 `secure: true`。
- **上传文件名**：`saveUpload` 已 sanitize（`basename` + 只保留 `[a-zA-Z0-9._-]`），防路径穿越。
- **GitHub token**：仅后端读取，不暴露给前端。
- **CORS**：未配置。生产同源（单端口）不需要；如分离部署需自行加 `@fastify/cors`。
- **SQL**：全部用 better-sqlite3 prepared statements，参数化查询，无注入风险。
