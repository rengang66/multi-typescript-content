# nextjs-content 内容管理系统

基于 **Next.js 14 App Router + TypeScript + Prisma + SQLite** 的内容管理系统（CMS），面向中小型站点/企业官网，覆盖「内容创作 → 多级审核 → 多渠道发布 → 运营统计 → 开放 API」的完整闭环。

项目为单机部署设计：Web 进程与 Worker 进程分离，SQLite 开启 WAL，定时任务、定时发布、失败重试全部由独立 Worker 执行。

---

## 一、功能特性

### 内容生产
- 内容列表：服务端分页、状态/栏目/关键词筛选、置顶与权重排序
- 富文本编辑：TipTap（标题、列表、引用、表格、链接、图片上传），支持 Markdown 模式切换
- 动态字段：按栏目绑定的「内容模型」渲染 text / textarea / richtext / number / date / select / image / video / file / relation 字段
- 草稿自动保存：每 30 秒保存，不产生版本、不改 `currentVersion`
- 版本管理：提交审核时生成快照，保留最近 20 个版本，支持行级 diff 对比与回滚
- 批量操作：批量删除、批量移动栏目、复制内容
- 全文检索：SQLite FTS5 + 触发器同步，关键词检索标题/摘要/正文

### 审核与发布
- 审核流程：栏目级流程优先、默认流程兜底；支持多步骤、`ANY`（或签）/ `ALL`（会签）
- 敏感词：Aho-Corasick 多模式匹配，命中不阻断提交，但返回命中列表供审核参考
- 状态机：所有内容状态流转集中在 `content.service.ts`，非法流转直接拒绝
- 多渠道发布：WEB / APP / MINI / H5 适配器，全部渠道成功才置为已发布
- 定时发布/下线：Worker 每分钟扫描生成任务，`dedupeKey` 保证同一内容同一计划时间只生成一条任务
- 失败重试：最多 3 次指数退避，支持手动重试失败渠道
- 审核超时提醒：按流程/系统配置的超时时长，同一内容每天最多提醒一次

### 运营与系统
- 媒体库：MIME 白名单 + magic number 校验 + 大小限制 + sharp 重编码；引用追踪，被引用媒体禁止删除
- 推荐位：按 `code` 管理，支持排序、生效时间窗口，开放 API 按序输出
- 评论：前台提交默认待审核，后台通过/驳回/软删除/回复
- 统计看板：生产、质量（通过率/驳回率/平均审核时长）、运营（PV/UV/点赞/分享/评论）、14 天趋势、Excel 导出
- 站内通知：审核、发布、超时提醒，顶栏 30 秒轮询未读数
- 操作日志：关键写操作记录 before/after diff，支持筛选与按保留天数清理
- 权限体系：RBAC 权限码 + 站点/栏目数据权限，页面与 Action 双重校验
- 系统配置：key-value 配置热刷新；敏感词批量导入；审核流程可视化配置
- 开放 API：HMAC-SHA256 签名、AES-256-GCM 加密存储 secret、5 分钟时间窗、令牌桶限流、ETag + Cache-Control
- 接口文档：`/api-docs` 在线查看全部开放接口与签名说明

### 默认角色

| 角色 | 编码 | 权限概览 |
|---|---|---|
| 管理员 | `ADMIN` | 全部权限（通配符 `*`） |
| 编辑 | `EDITOR` | 内容查看/新建/编辑/删除、媒体库 |
| 审核员 | `AUDITOR` | 内容查看、审核通过/驳回 |
| 运营 | `OPERATOR` | 内容查看、发布/下线、栏目、推荐位、评论、统计 |

### 内容状态机

```
DRAFT / REJECTED ──提交审核──> PENDING ──通过──> APPROVED ──发布──> PUBLISHED
                                   │                                  │
                                   └──驳回──> REJECTED                 └──下线──> OFFLINE
                                                                               │
                                                                     重新发布 ──┘（OFFLINE → APPROVED → PUBLISHED）

APPROVED / PUBLISHED / OFFLINE ──归档──> ARCHIVED
```

---

## 二、技术栈

| 分类 | 选型 |
|---|---|
| 框架 | Next.js 14.2（App Router / Server Actions / Route Handlers） |
| 语言 | TypeScript（strict） |
| 数据库 | SQLite（Prisma 6 + WAL） |
| 认证 | Auth.js v5（Credentials + JWT，bcryptjs） |
| 校验 | Zod |
| UI | Tailwind CSS 3 + 手写 shadcn 风格组件 + lucide-react |
| 富文本 | TipTap 2 |
| 图表 | Recharts 2 |
| 日志 | pino |
| 定时任务 | node-cron（独立 Worker 进程） |
| 文件处理 | sharp |
| 表格导出 | ExcelJS |
| 测试 | Vitest（单元）+ Playwright（E2E） |

---

## 三、目录结构

```
nextjs-content/
├── prisma/
│   ├── schema.prisma          # 全部数据模型
│   ├── seed.ts                # 幂等种子数据（角色/权限/管理员/站点/模型/栏目/流程）
│   └── dev.db                 # 本地 SQLite（自动生成，已 gitignore）
├── scripts/
│   ├── fts.sql                # FTS5 虚表与触发器（seed 时执行，可重复执行）
│   └── worker.ts              # 独立 Worker：定时发布/下线、任务消费、超时提醒、日志清理与备份
├── src/
│   ├── app/
│   │   ├── (admin)/           # 后台页面：dashboard、content、audit、category、media、
│   │   │                      # recommend、comment、stats、system/*
│   │   ├── (auth)/            # 登录、修改密码
│   │   ├── api/               # 认证、上传、健康检查、通知未读数、开放 API v1、评论
│   │   ├── api-docs/          # 在线接口文档
│   │   ├── 403/               # 无权限页
│   │   └── error.tsx          # 全局错误边界
│   ├── components/            # UI、布局、编辑器、各模块客户端组件
│   ├── lib/                   # db/auth/rbac/validators/签名/限流/存储/配置等基础设施
│   ├── server/
│   │   ├── services/          # 业务逻辑唯一出口（Prisma 只允许在此层使用）
│   │   └── actions/           # Server Actions：鉴权 + Zod + 调用 Service
│   ├── types/                 # NextAuth 类型扩展
│   ├── auth.config.ts         # Edge 安全的 Auth.js 基础配置（供 middleware 解码）
│   └── middleware.ts          # 登录守卫、首登强制改密
├── tests/
│   ├── unit/                  # 状态机、数据权限、敏感词、签名、校验、上传、限流等
│   └── e2e/                   # Playwright 全链路用例
├── ecosystem.config.js        # PM2 双进程（web + worker）
├── playwright.config.ts
├── vitest.config.ts
├── next.config.mjs            # 安全响应头、Server Actions 体积限制
├── tailwind.config.ts
└── .env                       # 本地环境变量（生产环境需替换）
```

---

## 四、快速开始

### 1. 环境要求

- Node.js **20+**（推荐 22 LTS）
- npm 10+
- Windows / Linux / macOS 均可

### 2. 安装依赖

```powershell
cd nextjs-content
npm install
```

### 3. 配置环境变量

项目自带可运行的 `.env`（开发用），生产部署前**必须**修改：

```dotenv
# SQLite 文件路径（相对 prisma/schema.prisma）
DATABASE_URL="file:./dev.db"

# Auth.js 会话加密密钥（生产务必替换为随机值）
AUTH_SECRET="请替换为随机字符串"
AUTH_TRUST_HOST="true"

# 开放 API secret 的 AES-256-GCM 密钥，必须是 32 字节 hex（64 个字符）
API_SECRET_KEY="请替换为64位hex"

# 初始化管理员（仅 seed 首次创建时使用）
ADMIN_USERNAME="admin"
ADMIN_INIT_PASSWORD="Admin@12345"

LOG_LEVEL="info"
NODE_ENV="development"
```

生成随机密钥：

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"   # AUTH_SECRET
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"      # API_SECRET_KEY
```

### 4. 初始化数据库

```powershell
npm run db:setup    # = prisma db push + prisma db seed
```

seed 会创建：权限字典、4 个默认角色、管理员账号、主站、文章/视频/图集模型、示例栏目、默认审核流程、示例敏感词、系统配置，并生成一套开放 API 凭证。

> 开放 API 的 **secret 只在 seed 首次生成时打印一次**，请立即保存。seed 可重复执行，不会重复创建数据；已存在 ApiKey 时不会重新生成。

### 5. 启动开发环境

```powershell
npm run dev       # Web：http://localhost:3000
npm run worker    # 另开终端：定时任务进程
```

### 6. 首次登录

- 地址：`http://localhost:3000/login`
- 账号：`admin` / `Admin@12345`（或你在 `.env` 中配置的账号密码）
- **首次登录会强制跳转修改密码**，修改完成后方可进入后台

---

## 五、使用说明

后台入口 `/dashboard`，左侧菜单按当前账号权限自动过滤。

| 菜单 | 路径 | 主要操作 |
|---|---|---|
| 仪表盘 | `/dashboard` | 内容总量、待审、今日新建、已发布、状态分布、最近更新 |
| 内容管理 | `/content` | 筛选、分页、新建、编辑、提交审核、发布/下线、复制、删除 |
| 内容编辑 | `/content/new`、`/content/:id/edit` | 富文本/Markdown、封面与正文图片、动态字段、定时发布、30 秒自动保存 |
| 版本管理 | `/content/:id/versions` | 版本列表、行级 diff、回滚 |
| 审核工作台 | `/audit` | 仅展示当前角色可处理的待审内容，通过/驳回（驳回必须填原因） |
| 栏目管理 | `/category` | 栏目树、新建/编辑/移动/删除、绑定内容模型、SEO 字段 |
| 媒体库 | `/media` | 上传、预览、复制 URL、删除（被引用时提示引用内容） |
| 推荐位 | `/recommend` | 新建推荐位、添加内容、上移/下移排序、移除 |
| 评论管理 | `/comment` | 状态筛选、通过/驳回、回复、软删除 |
| 统计看板 | `/stats` | 生产/质量/效率/运营指标、趋势图、Excel 导出 |
| 用户管理 | `/system/users` | 新建用户、分配角色、禁用、设置数据权限 |
| 角色权限 | `/system/roles` | 权限矩阵勾选，保存后立即生效 |
| 内容模型 | `/system/models` | 字段定义 JSON 编辑；改类型阻断、删字段二次确认、新增字段回填默认值 |
| 审核流程 | `/system/workflow` | 按栏目配置多步骤、角色、ANY/ALL、超时小时数 |
| 敏感词 | `/system/sensitive-words` | 批量导入、启停、删除 |
| 系统配置 | `/system/config` | 上传大小、默认发布渠道、审核超时、自动发布、日志/备份保留天数 |
| 操作日志 | `/system/logs` | 按动作/对象/操作人筛选，查看变更 diff |
| 接口文档 | `/api-docs` | 开放 API 列表、签名规则、curl 示例 |

### 典型内容流程

1. 编辑在「内容管理 → 新建内容」完成创作，选择栏目（决定动态字段与审核流程），保存草稿或直接提交审核
2. 提交时系统生成版本快照、扫描敏感词、通知该步骤审核人
3. 审核员在「审核工作台」通过或驳回；多步骤流程会按 `ANY/ALL` 规则推进
4. 末步通过后状态变为「已通过」；配置了自动发布则立即发布，否则由运营在内容列表发布
5. 发布成功后，站点/App 可通过开放 API 拉取；定时下线由 Worker 自动执行

---

## 六、开放 API

### 鉴权方式

请求头：

| Header | 说明 |
|---|---|
| `X-App-Key` | seed 生成的 appKey |
| `X-Timestamp` | 当前毫秒时间戳，允许 ±5 分钟偏差 |
| `X-Sign` | `HMAC-SHA256(secret, 待签名串)` 的十六进制小写 |

待签名串（字段之间用 `\n` 连接）：

```
METHOD
PATH（含 query，例如 /api/v1/contents?page=1）
TIMESTAMP
BODY（GET 为空字符串）
```

签名示例（Node.js）：

```javascript
import crypto from 'node:crypto'

const appKey = '<X-App-Key>'
const secret = '<seed 输出的 secret>'
const method = 'GET'
const path = '/api/v1/contents?page=1&pageSize=10'
const timestamp = Date.now().toString()
const body = ''
const sign = crypto
  .createHmac('sha256', secret)
  .update(`${method}\n${path}\n${timestamp}\n${body}`)
  .digest('hex')

const res = await fetch(`http://localhost:3000${path}`, {
  headers: { 'X-App-Key': appKey, 'X-Timestamp': timestamp, 'X-Sign': sign }
})
console.log(await res.json())
```

### 接口列表

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/v1/contents` | 已发布内容列表（category/tag/keyword/page/pageSize） |
| GET | `/api/v1/contents/:id` | 已发布内容详情（正文已 XSS 清洗） |
| GET | `/api/v1/categories` | 启用栏目树 |
| GET | `/api/v1/recommend/:code` | 推荐位内容（按 sort，过滤生效时间） |
| POST | `/api/v1/metrics/report` | 埋点上报（按天累加 PV/UV/点赞/分享） |
| POST | `/api/comments` | 前台评论提交（公开接口，限流 10 次/分钟/IP） |

内部接口：

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/health` | 健康检查（DB 可用返回 200） |
| POST | `/api/upload` | 媒体上传（需登录 + `media:manage`） |
| GET | `/api/notifications/unread-count` | 当前用户未读通知数 |

错误码：`401` 签名/时间戳错误，`403` scope 不足，`404` 内容不存在或未发布，`429` 触发限流。

---

## 七、可用脚本

| 命令 | 说明 |
|---|---|
| `npm run dev` | 开发模式（Web） |
| `npm run build` | 生产构建（先 `prisma generate`） |
| `npm run start` | 启动生产服务 |
| `npm run lint` | ESLint 检查 |
| `npm run typecheck` | TypeScript 类型检查 |
| `npm test` | 运行单元测试（Vitest） |
| `npm run test:watch` | 单元测试监听模式 |
| `npm run db:push` | 将 schema 同步到数据库 |
| `npm run db:migrate` | 生成并执行迁移（开发环境） |
| `npm run db:seed` | 执行种子数据 |
| `npm run db:setup` | `db push` + `db seed`（首次初始化） |
| `npm run worker` | 启动 Worker 进程 |
| `npm run e2e` | Playwright E2E（需先安装浏览器） |

测试与 E2E：

```powershell
npm test
npx playwright install chromium
npm run e2e
```

E2E 默认账号为 `admin / Admin@12345`，可通过 `E2E_ADMIN_USER`、`E2E_ADMIN_PASSWORD`、`E2E_BASE_URL` 覆盖。

---

## 八、生产部署

### 1. 构建

```powershell
npm ci
npm run db:setup      # 首次部署；已有数据库时跳过
npm run build
```

### 2. 环境变量

复制 `.env` 为生产配置，至少修改：

- `DATABASE_URL`：建议使用绝对路径，如 `file:/var/lib/nextjs-content/prod.db`
- `AUTH_SECRET`、`API_SECRET_KEY`：替换为随机值
- `NODE_ENV=production`
- `ADMIN_INIT_PASSWORD`：首次 seed 前修改

### 3. PM2 双进程

```powershell
npm i -g pm2
pm2 start ecosystem.config.js
pm2 status
pm2 logs cms-web
pm2 logs cms-worker
pm2 save
```

`ecosystem.config.js` 已配置：

- `cms-web`：`next start -p 3000`
- `cms-worker`：`tsx scripts/worker.ts`

> Worker 必须单独运行，且全局只运行一个实例；不要把它挂进 Next.js 进程或 Serverless 函数。

### 4. Nginx 反向代理示例

```nginx
server {
    listen 80;
    server_name cms.example.com;

    client_max_body_size 200m;   # 与视频上传上限保持一致

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # 上传文件可由 Nginx 直接托管（public/uploads）
    location /uploads/ {
        alias /srv/nextjs-content/public/uploads/;
        expires 7d;
        add_header Cache-Control "public";
    }
}
```

生产环境请配置 HTTPS，并保证 `AUTH_TRUST_HOST=true`（或 Auth.js 可识别的可信 Host）。

### 5. 健康检查与备份

- 健康检查：`GET /api/health`，DB 可用返回 `{"status":"ok","db":"ok"}`；不可用返回 503
- 每日 03:00 由 Worker 执行：
  - 清理超过 `logs.retentionDays` 的操作日志
  - `VACUUM INTO backups/yyyyMMdd.db` 生成数据库备份
  - 删除超过 `backup.retentionDays` 的旧备份
- 上传目录 `public/uploads/` 需纳入独立备份策略

PM2 健康检查示例：

```bash
pm2 start ecosystem.config.js
curl -f http://127.0.0.1:3000/api/health || pm2 restart cms-web
```

---

## 九、安全说明

- 密码仅以 bcrypt 哈希存储；账号禁用后，页面与 Action 鉴权都会拒绝
- 会话 JWT 8 小时滑动续期；首次登录强制改密
- 登录限流 5 次/分钟/IP，连续失败 5 次锁定 15 分钟
- 所有 Server Action 首行执行权限校验，前端隐藏按钮不作为安全边界
- 上传校验：MIME 白名单 + magic number + 扩展名一致性 + 大小上限 + 图片重编码
- 展示端 HTML 通过 `sanitizeContentHtml` 清洗（白名单标签/属性）
- 开放 API secret 使用 AES-256-GCM 加密入库，密钥只来自环境变量
- 已内置安全响应头：`X-Frame-Options`、`X-Content-Type-Options`、`Referrer-Policy`、`Permissions-Policy`
- 生产环境务必替换默认管理员密码、`AUTH_SECRET`、`API_SECRET_KEY`

---

## 十、已知限制

| 项 | 说明 |
|---|---|
| E2E | Playwright 用例已提供，但需本地执行 `npx playwright install chromium`，仓库不包含浏览器二进制 |
| PM2 | 双进程配置已提供，需在目标服务器安装 pm2 后实际启动验证 |
| 权限缓存 | 使用进程内内存缓存（5 分钟 TTL + 保存即失效），多实例部署需改为 Redis 等共享缓存 |
| 趋势统计 | 使用 JS 聚合替代 SQLite `strftime`，规避 Prisma DateTime 存储差异；数据量极大时建议迁移 PostgreSQL 并下推 SQL |
| 媒体缩略图 | 保留 `thumbnailUrl` 字段，当前未生成独立缩略图文件 |
| 排序交互 | 栏目与推荐位使用上移/下移 + `sort` 字段，未引入拖拽库 |
| 通知轮询 | 顶栏固定 30 秒轮询，未做页面可见性判断与退避 |
| 数据规模 | 单机 SQLite 适合中小流量；高并发写入建议迁移 PostgreSQL（Prisma 改 datasource 即可） |

---

## 十一、常见问题

**1. Windows 下构建提示 Prisma 文件被占用**

先停止正在运行的 `next start` / `next dev`（Prisma 查询引擎 DLL 被占用），再执行 `npm run build` 或 `npx prisma generate`。

**2. `prisma db seed` 提示找不到 tsx**

本项目已将 seed 命令固定为 `node ./node_modules/tsx/dist/cli.mjs prisma/seed.ts`，请确认已执行 `npm install`。

**3. 登录后一直跳转 `/change-password`**

说明当前账号 `mustChangePwd=true`，完成改密后会自动刷新会话标记；若仍循环，请清除浏览器该站点 Cookie 后重新登录。

**4. 上传文件返回「不支持的文件类型」**

只允许 `jpg/jpeg/png/gif/webp/mp4/webm/pdf`，且会校验真实文件头（magic number）。伪造扩展名会被拒绝。

**5. 定时发布没有执行**

确认 Worker 进程运行：`npm run worker`（生产：`pm2 logs cms-worker`）；同时确认内容状态为「已通过」且 `publishAt` 已到。

**6. 开放 API 返回 401**

依次检查：`X-App-Key` 是否正确、服务器时间是否准确（±5 分钟）、`path` 是否包含 query、GET 请求 body 是否为空、签名是否使用十六进制小写。

**7. 忘记管理员密码**

可在项目目录执行以下脚本重置（示例）：

```powershell
node -e "const b=require('bcryptjs');const {PrismaClient}=require('@prisma/client');const p=new PrismaClient();p.user.update({where:{username:'admin'},data:{passwordHash:b.hashSync('NewPass@123',10),mustChangePwd:true}}).then(()=>p.`$disconnect())"
```

重置后使用新密码登录，并会再次要求修改密码。

---

## 十二、相关文档

- 详细设计：`../nextjs-content-tool-chain/nextjs-content详细设计.md`
- 功能状态与验收证据：`../nextjs-content-tool-chain/feature_list.json`
- 会话进度与已知风险：`../nextjs-content-tool-chain/progress.md`
- 在线接口文档：启动后访问 `/api-docs`
