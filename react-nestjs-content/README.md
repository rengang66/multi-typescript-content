# React + NestJS 内容管理系统

基于 **React 18 + NestJS 10** 的内容管理系统，npm workspaces Monorepo，后端按业务拆分为 7 个独立 SQLite 数据库与 7 个独立 PrismaClient。接口以 `packages/contracts/openapi` 为唯一事实来源（Spectral 校验 + Orval 生成链路已可用，前端当前使用镜像契约的手写 typed API 层）。

## 技术栈（实际依赖）

| 层 | 选型 |
| --- | --- |
| 前端 | Vite 5、React 18、Ant Design 5、TanStack Query 5、zustand、react-router-dom 6、react-i18next、ECharts、Tiptap、axios |
| 后端 | NestJS 10、Prisma 5.22（7 schema）、passport-jwt / passport-local / passport-openidconnect、pino、zod、p-queue、bcryptjs、exceljs、multer、file-type 16、sharp、sanitize-html |
| 存储 | SQLite（WAL + busy_timeout + foreign_keys）+ FTS5 全文检索、AC 自动机敏感词 |
| 契约 | OpenAPI 3（`packages/contracts/openapi`，8 个 yaml）、Spectral、Orval 7 |
| 测试 | Jest + ts-jest（5 个套件 / 19 个用例） |
| 部署 | Docker 多阶段构建 + docker-compose（cms-server + nginx），或 PM2 + Nginx |

## 目录结构

```
react-nestjs-content/
├─ apps/
│  ├─ cms-server/           # NestJS 服务（组合根）：main.ts / app.module.ts / health.controller.ts
│  └─ admin-web/            # React 后台（Vite）
├─ libs/
│  ├─ common/               # 响应包络、异常、trace、日志、守卫、权限常量、数据权限、工具
│  ├─ auth/                 # 登录/JWT/刷新令牌/OIDC/用户/角色/权限/操作日志
│  ├─ content/              # 内容、模型、分类标签、版本、状态机、审核、敏感词、Outbox
│  ├─ publish/              # 站点、栏目、渠道适配器、发布记录、推荐位
│  ├─ media/                # 媒体库、磁盘存储、分片上传、缩略图、引用保护
│  ├─ interaction/          # 评论、举报、通知（INBOX / EMAIL、SMS 占位）
│  ├─ analytics/            # 埋点、看板、产量统计、报表导出
│  ├─ config/               # 系统配置（AES-256-GCM + 变更事件）、定时任务登记
│  └─ scheduler/            # 任务轮询、Outbox 投递、审核超时、清理与备份
├─ packages/
│  ├─ contracts/            # openapi/（8 个 yaml）+ generated/frontend-sdk（Orval 产物，不纳入 tsc/lint）
│  └─ prisma/               # 7 个 schema + generated/（7 个 Client）+ migrations/content/0001_fts5.sql
├─ scripts/                 # generate-clients / db-push / db-init / seed / contract-diff / copy-prisma-client
├─ deploy/                  # docker-compose.yml、nginx/、scripts/restore.sh
├─ data/                    # 运行时生成（db/、media/、report/、backup/），已 gitignore
└─ orval.config.ts、.eslintrc.cjs、tsconfig.base.json、README.md
```

## 环境要求

- Node.js >= 20（`engines` 已声明）
- npm >= 10
- Windows / Linux / macOS（示例命令以 PowerShell 书写）

## 快速开始

```powershell
cd react-nestjs-content
Copy-Item .env.example .env -Force   # 仓库已自带开发用 .env；生产请替换 JWT_SECRET / ENCRYPT_KEY
npm install                          # postinstall 自动执行 7 个 prisma generate
npm run db:init                      # 7 库 db push + FTS5 迁移 + prisma generate
npm run db:seed                      # 权限/角色/三个账号/配置/站点栏目/内容模型/敏感词/1 篇示例内容
```

启动开发环境（两个终端）：

```powershell
npm run dev:server               # http://localhost:3000/api/v1
npm run dev:web                  # http://localhost:5173（代理 /api 与 /files 到 3000）
```

### 默认账号（种子数据）

| 用户名 | 密码 | 角色 |
| --- | --- | --- |
| admin | Admin@123456 | SUPER_ADMIN（权限 `*`，数据范围 ALL） |
| editor | Admin@123456 | 内容编辑（数据范围 SELF） |
| auditor | Admin@123456 | 审核员 |

> 首次登录后请修改密码；密码策略为 8 位以上且包含大小写与数字，90 天强制更换。

## 环境变量

| 变量 | 默认值（`.env.example`） | 说明 |
| --- | --- | --- |
| `NODE_ENV` | `development` | 运行环境 |
| `PORT` | `3000` | 后端监听端口 |
| `CORS_ORIGIN` | `http://localhost:5173` | 允许的前端来源 |
| `JWT_SECRET` | `change-me` | 访问令牌签名密钥，生产必须替换 |
| `JWT_ACCESS_TTL` | `15m` | 访问令牌有效期 |
| `REFRESH_TTL_DAYS` | `7` | 刷新令牌有效天数 |
| `ENCRYPT_KEY` | 占位文本 | 配置加密密钥，必须是 64 位 hex（32 字节） |
| `AUTH_DB_URL` 等 7 个 | `file:./data/db/*.db` | 七库路径，相对仓库根；运行时展开为绝对路径 |
| `MEDIA_ROOT` | `data/media` | 媒体文件根目录 |
| `REPORT_DIR` | `data/report` | 报表输出目录 |
| `BACKUP_DIR` | `data/backup` | 数据库备份目录 |
| `LOG_LEVEL` | `info` | pino 日志级别 |
| `SEED_ADMIN_USERNAME` / `SEED_ADMIN_PASSWORD` | `admin` / `Admin@123456` | 种子管理员账号 |

## 常用脚本（与根 `package.json` 一致）

| 命令 | 说明 |
| --- | --- |
| `npm run dev:server` / `dev:web` | 本地开发（后端 ts-node，前端 Vite） |
| `npm run build` | 依次构建后端与前端 |
| `npm run build:server` | `tsc -p tsconfig.build.json`，再复制 Prisma Client 到 `apps/cms-server/dist` |
| `npm run build:web` | `tsc --noEmit` + `vite build`，输出 `apps/admin-web/dist` |
| `npm run typecheck` | 工作区 `--if-present` 扇出类型检查 |
| `npm run lint` | ESLint 检查 `apps/**`、`libs/**`、`orval.config.ts` |
| `npm test` | 工作区单元测试 |
| `npm run contract:lint` | Spectral 校验 `packages/contracts/openapi/*.yaml`（8 个文件，0 error） |
| `npm run contract:diff` | 契约破坏性检查（路径/方法级，以 git HEAD 为基线；未提交时提示文件不存在并视为无变更） |
| `npm run generate:sdk` | Orval 生成 7 模块 SDK 到 `packages/contracts/generated/frontend-sdk` |
| `npm run prisma:generate` | 重新生成 7 个 PrismaClient |
| `npm run db:push` | 仅建表（不生成客户端、不跑 raw SQL） |
| `npm run db:init` / `db:seed` | 初始化数据库（含 FTS5）/ 写入种子数据 |
| `npm run verify` | `contract:lint` + `typecheck` + `lint` + `test` |

## 验证与构建

```powershell
npm run verify    # 契约 + 类型检查 + Lint + 单测
npm run build     # 后端 tsc + 前端 vite build
```

单元测试覆盖 5 个套件、19 个用例：

| 套件 | 覆盖内容 |
| --- | --- |
| `content-state-machine.spec.ts` | 合法/非法状态迁移、草稿与审核分支 |
| `data-scope.spec.ts` | ALL / SITE / CATEGORY / SELF 的 where 生成 |
| `crypto.spec.ts` | AES-256-GCM 加解密与密文篡改检测 |
| `sanitize.spec.ts` | 富文本白名单清洗、危险标签与属性剥离 |
| `ac-automaton.spec.ts` | 敏感词多模式匹配、大小写归一、位置返回 |

## 接口概览

统一前缀 `/api/v1`，响应恒为 `{ code, messageKey, data, traceId }`。

| 领域 | 前缀 | 主要能力 |
| --- | --- | --- |
| 健康检查 | `/health` | 7 库 ping + 媒体目录写探测（失败 503） |
| 认证 | `/auth` | 登录、SSO 跳转/回调、刷新、登出、当前用户、改密 |
| 用户与权限 | `/users`、`/roles`、`/permissions` | 用户 CRUD、角色与权限勾选、数据范围 |
| 操作日志 | `/operation-logs` | 分页查询、前后快照 |
| 系统配置 | `/configs`、`/scheduled-jobs` | 配置读写（加密项脱敏）、定时任务查看/登记 |
| 内容 | `/contents`、`/content-models`、`/classifications`、`/tags` | 内容 CRUD、检索、敏感词检查、提交、发布、版本与回滚、模型与分类标签 |
| 审核 | `/audit-flows`、`/audit/tasks`、`/audit/records` | 流程配置、待办、通过/驳回、审核记录 |
| 发布 | `/sites`、`/categories`、`/publish`、`/recommend-slots` | 站点、栏目树、发布/重试/下线/记录、推荐位 |
| 媒体 | `/media` | 列表、上传、分片上传、文件夹、引用登记、裁剪、删除 |
| 互动 | `/comments`、`/comment-reports`、`/notifications` | 评论审核/回复、举报处理、站内通知 |
| 统计 | `/analytics` | 埋点上报、看板、产量统计、报表生成与下载 |

## 前端页面

登录、SSO 回调、看板、内容列表、内容编辑（Tiptap）、审核工作台、移动端审批、敏感词、发布记录、站点与栏目、推荐位、媒体库、评论、通知、数据分析、用户管理、角色权限、系统配置、操作日志、404，共 20 个路由页面；菜单与按钮由 `<Permission code="...">` 按权限码控制显示。

## 关键约定（实际实现）

- **统一响应包络**：`{ code, messageKey, data, traceId }`；错误码分段（9xxxx 通用、1xxxx auth、2xxxx content、3xxxx publish、4xxxx media、5xxxx interaction、6xxxx analytics、7xxxx config），前端按 `messageKey` 做 i18n。
- **状态机唯一出口**：`CONTENT_STATUS` / `TRANSITIONS` / `assertTransit` 位于 `libs/content/src/content.constants.ts`，只允许经 `ContentStateService.changeStatus` 迁移。
- **Outbox 事件**：事件写入 content 库 `OutboxEvent`，scheduler 每 5 秒投递，`publish` / `analytics` 通过 `OutboxHandlerRegistry` 消费；发布/重试/下线/报表任务通过 `JobHandlerRegistry` 注册。
- **数据权限**：`ALL / SITE / CATEGORY / SELF` 由 `buildDataScopeWhere` 转换为 Prisma 条件，角色 `scopeValue` 存 JSON 数组。
- **权限校验**：后端为自研 `JwtAuthGuard` → `PermissionsGuard(@RequirePermissions)`，前端用 `<Permission code="...">` 控制展示；`@casl/ability` 已在前端依赖中但当前未接入（保留占位）。
- **SQLite 串行写**：每个模块的 PrismaService 内置 p-queue 写队列，连接初始化执行 `journal_mode=WAL`、`busy_timeout=5000`、`synchronous=NORMAL`、`foreign_keys=ON`。
- **数据库路径**：`.env` 中 `file:./data/db/*.db` 以仓库根为基准，`resolveDatabaseUrl()` 在脚本与运行时展开为绝对路径（避免 Prisma 以 schema 目录为基准解析）。
- **跨 lib 导入**：统一相对路径，禁止包名 `@cms/*`（Node 运行时无法解析 TS 源）。`libs/<m>/src` 顶层文件用 `../../common/src`，`src` 子目录内用 `../../../common/src`。
- **前端请求**：统一走 `src/api/http.ts` 拦截器（解包包络、401 单飞刷新、`messageKey` → `t()`），API 层是手写 typed 函数（`src/api/index.ts`），未使用 Orval 产物。
- **媒体安全**：MIME 白名单 + `file-type` 魔数校验，sharp 生成缩略图/水印，被内容引用时拒绝删除（409）。

## 重置开发数据

```powershell
Remove-Item -Recurse -Force data
npm run db:init; npm run db:seed
```

## 部署（由使用者执行）

镜像构建上下文必须为仓库根目录：

```powershell
cd react-nestjs-content
npm run build:web                                  # 先产出前端静态文件（nginx 直接挂载 dist）
$env:JWT_SECRET="<随机密钥>"; $env:ENCRYPT_KEY="<64位hex>"
docker compose -f deploy/docker-compose.yml up -d --build
```

- 访问入口：`http://<host>:8080`（nginx 提供前端静态资源，`/api` 反代 `cms-server:3000`，`/files` 直出媒体文件）
- 容器内环境变量：7 个 `*_DB_URL=file:/data/db/*.db`、`MEDIA_ROOT=/data/media`、`REPORT_DIR=/data/report`、`BACKUP_DIR=/data/backup`
- 数据卷：`cms-data:/data`（db、media、report、backup）
- 不使用容器时：`node apps/cms-server/dist/apps/cms-server/src/main.js`（PM2 托管）+ Nginx 使用 `deploy/nginx/default.conf`
- 备份恢复：`scheduler` 每 6 小时 `VACUUM INTO` 快照到 `BACKUP_DIR`；恢复执行 `deploy/scripts/restore.sh <备份文件>`

## 生产注意事项

1. `JWT_SECRET` 与 `ENCRYPT_KEY` 必须替换为高强度随机值，`ENCRYPT_KEY` 长度不足 32 会拒绝启动。
2. `ENCRYPT_KEY` 用于配置项加密；更换后已加密配置需重新录入。
3. 7 个 `*.db` 必须整体同一时间点备份，避免跨库不一致。
4. OIDC/SSO 需先在「系统配置」填写 `auth.oidc.*`，未配置时登录返回 `10005`。
5. 第三方渠道与 Email/SMS 为占位实现（`PLACEHOLDER` / `SKIPPED`），接入时实现对应 Adapter 并注册。
6. 前端主包当前约 2.9 MB（gzip 约 955 KB），Vite 会给出 chunk 体积警告；如需优化可在 `vite.config.ts` 配置 `manualChunks` 拆包。

## 已知限制

- OIDC/SSO 已完成策略与守卫实现，尚未接入真实 IdP 联调。
- 媒体上传、图片处理、评论写路径、推荐位仅有接口与实现，尚未做端到端回归与压测。
- 第三方发布渠道、邮件/短信通知、图片机审为占位实现，返回 `PLACEHOLDER` / `SKIPPED`。
- 前端仅通过 `tsc` 与 `vite build` 校验，尚未接入浏览器端 E2E。
- Docker 镜像尚未实际构建，`sharp` 二进制需在目标镜像内验证。
