# Vue3 + NestJS 内容管理系统（vue3-nestjs-content）

一套可直接单机部署的内容管理系统（CMS），覆盖「内容创作 → 审核 → 多渠道发布 → 运营统计」的完整闭环。前端基于 Vue 3 + TypeScript + Ant Design Vue，后端基于 NestJS 10 + Prisma + SQLite，自带权限体系、审核流程引擎、敏感词检测、媒体库、评论管理、统计看板与开放 API。

- 仓库总览：[../README.md](../README.md)
- 前端目录：[web/](./web/)
- 后端目录：[server/](./server/)

## 目录

- [功能特性](#功能特性)
- [技术栈](#技术栈)
- [目录结构](#目录结构)
- [环境要求](#环境要求)
- [本地开发](#本地开发)
- [环境变量](#环境变量)
- [生产部署](#生产部署)
- [使用说明](#使用说明)
- [开放 API](#开放-api)
- [常用命令](#常用命令)
- [测试与验证](#测试与验证)
- [常见问题](#常见问题)

## 功能特性

### 内容生产

- 内容模型与动态字段：模型自定义字段（文本、多行文本、富文本、图片、视频、文件、数字、日期、下拉、关联），字段值以 JSON 存储，运行时用 zod 生成校验规则
- 双编辑器：WangEditor 富文本（入库前由后端 `sanitize-html` 清洗）、md-editor-v3 Markdown
- 草稿自动保存、内容复制、批量操作（批量提交/删除，每批 ≤100 条并返回 `{ success, failed }`）
- 内容状态机：`DRAFT → PENDING → AUDITING → APPROVED / REJECTED`，`APPROVED → PUBLISHED / OFFLINE`，`PUBLISHED ↔ OFFLINE`，`ARCHIVED → DRAFT`；非法流转返回 400
- 版本管理：每次保存生成版本，支持版本列表、字段级 diff 与回滚
- 导入导出：Excel 模板下载、Excel 批量导入、Word（.docx）导入、Excel 导出
- 内容预览：PC / 移动端双视图预览

### 审核与合规

- 审核流程引擎：按 `CATEGORY → MODEL → DEFAULT` 优先级匹配流程，节点支持「会签 SIGN / 或签 OR」、审批人（角色或指定用户）、超时小时数
- 审核任务：待办列表、通过/驳回（驳回必须填写意见）、审核记录时间线、超时任务标红提醒
- 移动审批：`/mobile/audit` 移动端布局，适合手机上快速处理待办
- 敏感词：AC 自动机多模式匹配、分级（普通/高危）、批量导入、正文实时检测与高亮
- 富文本安全：统一 `sanitize-html` 清洗，避免 XSS

### 发布管理

- 五个渠道适配器：`WEB`、`APP`、`MINI`（小程序）、`H5`、`THIRD`（第三方），通过 `CHANNEL_ADAPTERS` token 注入，新增渠道只需新增适配器
- 发布模式：立即发布、定时发布（cron 每分钟扫描到点任务）、下线
- 失败重试：指数退避，最多 3 次；发布记录可查看错误原因与下次重试时间，支持手动重试

### 站点与媒体

- 站点管理、栏目树（新增/编辑/移动/删除，移动时做环路校验）
- 推荐位：手工指定内容或按规则（按栏目 + 条数）自动填充，支持生效时间区间的预览
- 媒体库：图片/视频/音频/文档，上传校验 magic number、图片经 `sharp` 压缩并加水印，支持引用关系查询（删除前提示被引用）
- 存储适配器：本地按 `uploads/yyyy/MM` 落盘，通过 `STORAGE_ADAPTER` token 可替换为对象存储

### 标签、分类与评论

- 标签：使用次数统计、Top 榜、同名合并
- 分类：树形结构，支持子分类与层级调整
- 评论：先审后发/先发后审两种模式，通过/驳回/屏蔽/回复/删除，举报处理

### 统计与系统管理

- 统计看板：生产、质量、运营、效率、资源五个维度，ECharts 折线/饼/条形图，支持日期区间与导出
- 用户管理：角色分配、重置密码、启用/停用
- 角色权限：菜单 + 按钮两级权限码分配，数据范围（全部/按站点/按栏目/仅本人）
- 系统配置：分组展示，布尔/数字/文本自适应控件，敏感项以 AES-256-GCM 加密存储
- 操作日志：关键写操作留痕，支持筛选与 Excel 导出
- 通知中心：站内信 + 邮件（SMTP 可留空跳过）+ 短信适配器预留

### 工程能力

- 统一响应体 `{ code: 0, message: 'success', data }`，异常统一过滤且不泄露堆栈
- 全局 `ValidationPipe(whitelist + transform)`、全局 JWT 守卫与权限守卫
- SQLite 启用 WAL + `busy_timeout`，写操作走事务，cron 任务幂等
- Swagger 接口文档、健康检查 `/api/health`（DB、磁盘、版本、运行时长）

## 技术栈

| 层 | 技术 |
|---|---|
| 前端 | Vue 3.5、Vite 5、TypeScript（strict）、Ant Design Vue 4、Pinia、Vue Router 4、Axios、WangEditor 5、md-editor-v3、ECharts（vue-echarts）、dayjs、vue-cropper、Vitest |
| 后端 | NestJS 10、Prisma 5.22、SQLite（WAL）、JWT + Passport、@nestjs/schedule、pino、Swagger、zod、class-validator、sanitize-html、sharp、exceljs、mammoth、multer、nodemailer、bcryptjs、svg-captcha、jest |
| 部署 | Nginx + PM2（单机）或 Docker Compose |

## 目录结构

```
vue3-nestjs-content/
├── server/                     # 后端（NestJS）
│   ├── prisma/
│   │   ├── schema.prisma       # 36 个数据模型
│   │   ├── migrations/         # 数据库迁移
│   │   └── seed.ts             # 初始化数据（可重复执行）
│   ├── src/
│   │   ├── main.ts             # 入口：全局前缀 / 校验 / CORS / Swagger
│   │   ├── app.module.ts       # 模块装配
│   │   ├── common/             # 常量、装饰器、守卫、拦截器、过滤器、工具
│   │   ├── config/             # 配置映射
│   │   ├── infra/              # 存储 / SSO / AI 审核 / 通知适配器
│   │   ├── prisma/             # PrismaService（WAL、健康检查）
│   │   ├── scheduler/          # 全部 cron 任务（唯一位置）
│   │   └── modules/            # 22 个业务模块
│   ├── .env.example
│   └── package.json
├── web/                        # 前端（Vue 3）
│   ├── src/
│   │   ├── api/                # 接口封装（统一走 utils/request.ts）
│   │   ├── components/         # ProTable、动态表单、富文本、图片上传等 10 个通用组件
│   │   ├── layouts/            # 后台布局 / 移动端布局
│   │   ├── router/             # 静态路由 + 后端菜单动态路由
│   │   ├── stores/             # auth / permission / app
│   │   ├── views/              # 24 个业务页面
│   │   └── utils/              # 请求层（token、401 刷新队列）、令牌存取
│   ├── tests/                  # Vitest 单测
│   ├── vite.config.ts
│   └── package.json
├── deploy/                     # 部署文件
│   ├── Dockerfile.server
│   ├── Dockerfile.web
│   ├── docker-compose.yml
│   ├── nginx.conf
│   ├── ecosystem.config.js     # PM2
│   └── server.env.production.example
└── README.md                   # 本文件
```

## 环境要求

- Node.js **20+**（推荐 22）
- npm 10+
- 无需额外数据库：使用 SQLite 文件数据库
- 生产环境建议：Nginx 1.20+、PM2（或 Docker 20+ / Docker Compose v2）

## 本地开发

### 1. 启动后端

```bash
cd server
npm install

# 复制环境变量模板，并按需修改密钥
# Windows: copy .env.example .env
cp .env.example .env

# 生成 Prisma Client、建库、灌入初始数据
npx prisma generate
npx prisma migrate dev
npm run db:seed

npm run start:dev
```

启动后：

- 接口地址：`http://localhost:3000/api`
- 接口文档：`http://localhost:3000/api-docs`
- 健康检查：`http://localhost:3000/api/health`

### 2. 启动前端

```bash
cd web
npm install
npm run dev
```

访问 `http://localhost:5173`。开发服务器已将 `/api` 与 `/uploads` 代理到 `http://localhost:3000`。

### 3. 默认账号

| 账号 | 密码 | 角色 |
|---|---|---|
| `admin` | `Admin@123` | 超级管理员 |

> 首次登录后请立即在「系统管理 → 用户管理」中修改密码。

种子数据同时会创建：5 个角色（超级管理员、编辑、审核员、运营、分析师）、76 个权限码、11 个菜单、默认站点与栏目、3 个内容模型、默认审核流程（一审 → 终审）、5 个发布渠道、演示标签/分类/敏感词/推荐位/内容与指标，以及开放 API 演示应用 `cms-demo-app`。

## 环境变量

后端读取 `server/.env`（模板见 [server/.env.example](./server/.env.example)）：

| 变量 | 说明 | 示例 |
|---|---|---|
| `NODE_ENV` | 运行环境 | `development` |
| `PORT` | 后端端口 | `3000` |
| `API_PREFIX` | 全局路由前缀 | `/api` |
| `CORS_ORIGINS` | 允许跨域来源，逗号分隔 | `http://localhost:5173` |
| `DATABASE_URL` | SQLite 文件路径（相对 `server/prisma`） | `file:./dev.db` |
| `JWT_ACCESS_SECRET` | access token 密钥 | **必须替换** |
| `JWT_REFRESH_SECRET` | refresh token 密钥 | **必须替换** |
| `JWT_ACCESS_EXPIRES` / `JWT_REFRESH_EXPIRES` | 令牌有效期 | `2h` / `7d` |
| `CONFIG_AES_KEY` | 系统配置加密密钥，32 字节 hex | **必须替换**，`openssl rand -hex 32` 生成 |
| `UPLOAD_DIR` | 上传目录 | `uploads` |
| `MAX_UPLOAD_SIZE` | 单文件大小上限（字节） | `10485760` |
| `UPLOAD_ALLOWED_MIME` | 允许的 MIME，逗号分隔 | `image/png,application/pdf` |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_SECURE` / `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM` | 邮件通知，留空则跳过发送 | — |
| `LOG_LEVEL` | 日志级别 | `info` |
| `BACKUP_DIR` / `BACKUP_KEEP_DAYS` | 备份目录与保留天数 | `backups` / `7` |
| `OPEN_API_TIME_WINDOW` | 开放 API 时间戳容差（秒） | `300` |

前端可选变量：在 `web/.env.local` 中设置 `VITE_API_BASE`（默认 `/api`）。

## 生产部署

### 方式一：PM2 + Nginx（单机）

```bash
# 1. 构建
cd server && npm ci && npx prisma generate && npm run build && npm ci --omit=dev
cd ../web && npm ci && npm run build

# 2. 配置生产环境变量（务必替换密钥）
#    参照 deploy/server.env.production.example 写入 server/.env

# 3. 初始化数据库
cd ../server
npx prisma migrate deploy
npm run db:seed

# 4. 启动后端（PM2）
cd ..
pm2 start deploy/ecosystem.config.js
pm2 save

# 5. Nginx 托管前端 dist 并反向代理 /api、/uploads、/api-docs
#    可参考 deploy/nginx.conf 的 server 段
```

> PM2 配置固定 `instances: 1`：SQLite 为单写者模型，多实例会争抢写锁。

### 方式二：Docker Compose

```bash
# 在项目根目录创建 .env 供 compose 读取
# JWT_ACCESS_SECRET=...
# JWT_REFRESH_SECRET=...
# CONFIG_AES_KEY=...            # openssl rand -hex 32
# CORS_ORIGINS=http://your-domain

cd deploy
docker compose up -d --build
```

- 前端：`http://<host>/`（Nginx，监听 80）
- 后端：`http://<host>:3000`（容器内部由 Nginx 反代，通常无需直接暴露）
- 数据卷：`cms-db`（数据库）、`cms-uploads`（上传文件）、`cms-backups`（备份）
- 容器启动时自动执行 `prisma migrate deploy`

首次部署后请手动执行一次种子数据（仅首次）：

```bash
docker compose exec server npx prisma db seed
```

### 上线检查清单

- [ ] 替换 `JWT_ACCESS_SECRET`、`JWT_REFRESH_SECRET`、`CONFIG_AES_KEY`
- [ ] 修改 `admin` 初始密码，禁用或删除演示账号
- [ ] 按需关闭或限制 `/api-docs` 访问
- [ ] 配置 HTTPS、`CORS_ORIGINS` 与实际域名一致
- [ ] 设定 `uploads/` 与数据库文件的定期备份（`BACKUP_DIR`、`BACKUP_KEEP_DAYS`）
- [ ] 确认 `uploads/` 目录不可执行脚本

## 使用说明

### 登录与菜单

访问 `/login`，输入账号、密码与图形验证码（验证码 5 分钟有效且一次性）。登录后菜单由后端 `GET /api/auth/profile` 按权限返回，前端据此动态注册路由；无权限的菜单与按钮不会显示。

### 内容生产流程

1. 「内容管理 → 内容列表」点击新建，选择内容模型与栏目
2. 填写标题、正文（富文本或 Markdown）及模型扩展字段，可随时保存草稿、自动保存、预览
3. 「提交审核」后内容进入 `PENDING → AUDITING`，按匹配到的审核流程生成节点任务
4. 审核员在「内容审核 → 待审核」或移动端 `/mobile/audit` 处理：通过或驳回（驳回必填意见）
5. 审核通过后内容为 `APPROVED`，在内容列表执行「发布」，选择渠道；也可设置定时发布时间
6. 「发布管理 → 发布记录」查看各渠道结果，失败可手动重试；需要下架时执行「下线」

### 审核流程配置

「内容审核 → 审核流程」可按栏目、按模型或默认配置流程。每个节点可设置会签/或签、审批人（角色 `ROLE:XXX` 或用户 `USER:id`）、超时小时数。超级管理员可代审任一节点。

### 媒体与推荐位

- 「媒体库」支持多选上传，图片自动压缩；可编辑名称、文件夹、标签、版权；删除前会提示被哪些内容引用
- 「站点栏目 → 推荐位」支持手工挑选已发布内容或按栏目规则自动填充，并可预览生效效果

### 系统管理

- 用户：新增/编辑、分配角色、重置密码、启停用
- 角色：分配菜单与按钮权限、设置数据范围（全部/按站点/按栏目/仅本人）
- 配置：按分组修改系统参数，加密项留空表示不修改
- 日志：按时间、操作人、动作、关键词筛选并导出

## 开放 API

用于第三方系统对接，路由前缀 `/api/open`。

### 请求头

| 请求头 | 说明 |
|---|---|
| `X-App-Key` | 应用标识，演示应用为 `cms-demo-app` |
| `X-Timestamp` | 秒级 Unix 时间戳，与服务器时间偏差需在 `OPEN_API_TIME_WINDOW` 内 |
| `X-Sign` | 签名，见下方算法 |

### 签名算法

```
sign = HMAC-SHA256(key = appSecret, message = appKey + "\n" + timestamp)  // 小写 hex
```

并按 `appKey` 做每分钟限流。

### 调用示例

```bash
APP_KEY=cms-demo-app
APP_SECRET=<种子数据中的 appSecret>
TS=$(date +%s)
SIGN=$(printf "%s\n%s" "$APP_KEY" "$TS" | openssl dgst -sha256 -hmac "$APP_SECRET" | awk '{print $2}')

curl -X GET "http://localhost:3000/api/open/contents?page=1&pageSize=10" \
  -H "X-App-Key: $APP_KEY" \
  -H "X-Timestamp: $TS" \
  -H "X-Sign: $SIGN"
```

```javascript
import crypto from 'node:crypto';

const appKey = 'cms-demo-app';
const appSecret = '<种子数据中的 appSecret>';
const timestamp = String(Math.floor(Date.now() / 1000));
const sign = crypto
  .createHmac('sha256', appSecret)
  .update(`${appKey}\n${timestamp}`)
  .digest('hex');

const res = await fetch('http://localhost:3000/api/open/contents?page=1&pageSize=10', {
  headers: { 'X-App-Key': appKey, 'X-Timestamp': timestamp, 'X-Sign': sign },
});
console.log(await res.json());
```

### 可用接口

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/open/contents` | 拉取已发布内容列表 |
| POST | `/api/open/sync` | 内容同步 |
| POST | `/api/open/publish-callback` | 第三方渠道发布回调 |
| POST | `/api/open/upload` | 第三方上传 |

## 常用命令

### 后端（`server/`）

| 命令 | 说明 |
|---|---|
| `npm run start:dev` | 开发模式（watch） |
| `npm run build` | 编译到 `dist/` |
| `npm run start:prod` | 以 `node dist/main.js` 启动 |
| `npm run prisma:generate` | 生成 Prisma Client |
| `npm run prisma:migrate` | 开发环境迁移 |
| `npm run prisma:deploy` | 生产环境应用迁移 |
| `npm run db:seed` | 灌入初始数据（幂等） |
| `npm run lint` / `npm run typecheck` / `npm test` | 静态检查 / 类型检查 / 单元测试 |
| `npm run test:cov` | 覆盖率 |

### 前端（`web/`）

| 命令 | 说明 |
|---|---|
| `npm run dev` | 开发服务器（5173） |
| `npm run build` | 类型检查 + 构建到 `dist/` |
| `npm run preview` | 本地预览构建产物 |
| `npm run lint` / `npm run typecheck` / `npm run test` | 静态检查 / 类型检查 / 单元测试 |

## 测试与验证

分别验证前后端（安装依赖 → Prisma → lint → typecheck → test）：

```bash
# 后端
cd server
npm install
npx prisma generate && npx prisma validate
npm run lint && npm run typecheck && npm test
npm run build

# 前端
cd ../web
npm install
npm run lint && npm run typecheck && npm run test
npm run build
```

当前基线：

| 检查 | 结果 |
|---|---|
| 后端 `lint` / `typecheck` / `test` | 通过 / 通过 / 22 用例通过 |
| 前端 `lint` / `typecheck` / `test` | 通过 / 通过 / 2 用例通过 |
| 后端 `build` / 前端 `build` | 均通过 |
| 接口冒烟 | 31 个 GET 接口全部 200 |

## 常见问题

**登录提示「缺少验证码标识」**
登录必须携带 `captchaId` 与 `captcha`。先调用 `GET /api/auth/captcha` 获取，验证码 5 分钟过期且一次性使用；页面刷新后需重新获取。

**上传失败或提示类型不允许**
检查 `MAX_UPLOAD_SIZE` 与 `UPLOAD_ALLOWED_MIME`，Nginx 默认放开 20MB（`client_max_body_size`），更大文件需同步调整。

**修改了系统配置但读取的仍是旧值**
敏感配置以 AES-256-GCM 加密存储，若更换 `CONFIG_AES_KEY` 将无法解密历史值，需要重新保存这些配置项。

**定时发布未触发**
定时任务仅在 `server/src/scheduler/` 中注册（每分钟扫描到点任务）。请确认后端进程常驻、系统时间正确，且内容状态为 `APPROVED` 并已设置 `scheduledAt`。

**SQLite 报 `database is locked`**
SQLite 为单写者模型：后端必须单实例运行（PM2 固定 1 实例、Docker 不横向扩容），并且已启用 `WAL` 与 `busy_timeout=5000`。

**数据库与上传文件迁移到新机器**
停止服务后复制 `server/prisma/prod.db`（或 `dev.db`）与 `uploads/` 目录即可；迁移后执行一次 `npx prisma migrate deploy` 确保结构一致。

## 安全说明

- 富文本一律经后端 `sanitize-html` 清洗，前端 `v-html` 仅渲染已清洗内容
- 前端 `v-perm` 仅控制展示，真实鉴权由后端 `JwtGuard` + `PermGuard` 与数据范围过滤保证
- 密码使用 bcrypt 存储；连续 5 次密码错误会锁定账号 15 分钟，登录成功后失败计数清零
- 生产环境请务必替换全部默认密钥，并限制接口文档与开放 API 的访问范围
