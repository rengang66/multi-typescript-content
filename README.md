# multi-typescript-content-manage · 多 TypeScript 框架内容管理系统

一个以 **TypeScript** 为核心的多框架内容管理系统（CMS）合集仓库。

每个子项目都是一套可独立运行、独立部署的完整 CMS，覆盖「内容创作 → 多级审核 → 多渠道发布 → 运营统计」的完整闭环；框架不同、业务与技术目标一致，便于横向对比同一套需求在不同 TypeScript 技术栈下的实现方式。

---

## 一、仓库结构

```
multi-typescript-content-manage/
├── nextjs-content/          # 子项目一：Next.js 14 全栈 CMS（已完成）
├── vue3-nestjs-content/     # 子项目二：Vue 3 + NestJS 前后端分离 CMS（已完成）
├── react-nestjs-content/    # 子项目三：React 18 + NestJS 10 多库 Monorepo CMS（已完成）
├── .screenshots/            # 文档与界面截图资源
├── .gitignore
├── README.md                # 本文件：仓库总览与版本信息
└── LICENSE                  # MIT 开源协议
```

后续新增子项目将直接以独立目录的形式放在仓库根目录，互不干扰、各自拥有独立的依赖与启动方式。

---

## 二、子项目一览

| 子项目 | 技术栈 | 版本 | 状态 |
|---|---|---|---|
| [nextjs-content](nextjs-content/) | Next.js 14（App Router）+ TypeScript + Prisma + SQLite | **v1.0.0** | 已完成，可运行 |
| [vue3-nestjs-content](vue3-nestjs-content/) | Vue 3 + Vite + Ant Design Vue + NestJS + Prisma + SQLite | **v1.0.0** | 已完成，可运行 |
| [react-nestjs-content](react-nestjs-content/) | React 18 + Vite + Ant Design 5 + NestJS 10 + Prisma（7 库）+ SQLite | **v1.0.0** | 已完成，可运行（7 项待补实测） |

> 各子项目的功能说明、部署与使用文档见对应目录下的 `README.md`。

### 架构差异速览

| 维度 | nextjs-content | vue3-nestjs-content | react-nestjs-content |
|---|---|---|---|
| 架构形态 | 全栈单体（App Router + Route Handlers） | 前后端分离（NestJS API + Vue SPA） | npm workspaces Monorepo（NestJS API + React SPA，7 个独立 SQLite 库） |
| 前端 | React 18 + Tailwind CSS | Vue 3.5 + Ant Design Vue 4 + Pinia | React 18 + Ant Design 5 + TanStack Query + zustand |
| 后端 | Next.js Route Handlers | NestJS 10（Controller / Guard / Service 分层） | NestJS 10（9 个 lib + 7 个 PrismaClient，按业务分库） |
| 定时任务 | 独立 Worker 进程 | `@nestjs/schedule` cron（单进程内） | `libs/scheduler` 统一调度（任务轮询 + Outbox 投递） |
| 部署单元 | Web + Worker 双进程（PM2） | Server + Web（Nginx）或 Docker Compose | cms-server + nginx（Docker Compose，或 PM2 + Nginx） |
| 测试 | Vitest + Playwright E2E | Jest（后端）+ Vitest（前端） | Jest（5 套件 / 19 用例） |

---

## 三、版本信息

### 仓库版本

| 项 | 值 |
|---|---|
| 仓库版本 | v0.3.0 |
| 首发时间 | 2026-12 |
| 维护状态 | 持续迭代 |
| 许可协议 | MIT |

### 子项目版本明细

| 子项目 | 当前版本 | 框架版本 | 运行时要求 | 本次更新内容 |
|---|---|---|---|---|
| nextjs-content | v1.0.0 | Next.js 14.2 / React 18 / Prisma 6 | Node.js ≥ 20（推荐 22 LTS）、npm ≥ 10 | 首个完整版本：内容生产、审核发布、媒体库、推荐位、评论、统计、权限、开放 API、独立 Worker 全部就绪 |
| vue3-nestjs-content | v1.0.0 | Vue 3.5 / Vite 5 / NestJS 10 / Prisma 5.22 | Node.js ≥ 20（推荐 22 LTS）、npm ≥ 10 | 首个完整版本：22 个后端模块 + 24 个前端页面，内容状态机、审核流引擎、5 渠道发布、媒体与统计、RBAC 与开放 API 全部就绪 |
| react-nestjs-content | v1.0.0 | React 18.3 / Vite 5.4 / NestJS 10 / Prisma 5.22 | Node.js ≥ 20、npm ≥ 10 | 首个完整版本：npm workspaces Monorepo，7 个独立 SQLite 库与 7 个 PrismaClient，契约优先（OpenAPI + Spectral + Orval），28 项功能中 21 项完成、7 项待补实测 |

### 版本号约定

采用语义化版本（SemVer）：

- **主版本号（Major）**：不兼容的接口或数据模型变更
- **次版本号（Minor）**：向后兼容的功能新增
- **修订号（Patch）**：向后兼容的问题修复

---

## 四、快速开始

### 4.1 nextjs-content（v1.0.0）

```powershell
cd nextjs-content
npm install
npm run db:setup    # 初始化数据库并写入种子数据
npm run dev         # Web：http://localhost:3000
npm run worker      # 另开终端：定时任务进程（定时发布/下线、超时提醒、日志清理与备份）
```

- 默认账号：`admin` / `Admin@12345`（首次登录强制修改密码）
- 在线接口文档：`http://localhost:3000/api-docs`
- 生产部署、环境变量、Nginx 与 PM2 配置：见 [nextjs-content/README.md](nextjs-content/README.md)

### 4.2 vue3-nestjs-content（v1.0.0）

需要两个终端分别启动后端与前端：

```powershell
# 终端一：后端（NestJS + Prisma + SQLite）
cd vue3-nestjs-content/server
npm install
copy .env.example .env      # 修改 JWT_ACCESS_SECRET / JWT_REFRESH_SECRET / CONFIG_AES_KEY
npx prisma generate
npx prisma migrate dev
npm run db:seed             # 写入 admin、角色权限、菜单、站点栏目、内容模型、审核流程、渠道等
npm run start:dev           # API：http://localhost:3000/api

# 终端二：前端（Vue 3 + Vite）
cd vue3-nestjs-content/web
npm install
npm run dev                 # Web：http://localhost:5173
```

- 默认账号：`admin` / `Admin@123`
- 接口文档：`http://localhost:3000/api-docs`
- 健康检查：`http://localhost:3000/api/health`
- 前端已将 `/api`、`/uploads` 代理到 `http://localhost:3000`
- 生产部署（PM2 + Nginx 或 Docker Compose）、环境变量与使用说明：见 [vue3-nestjs-content/README.md](vue3-nestjs-content/README.md)

### 4.3 react-nestjs-content（v1.0.0）

npm workspaces Monorepo，根目录一次安装即可：

```powershell
cd react-nestjs-content
Copy-Item .env.example .env -Force   # 仓库已带开发用 .env；生产请替换 JWT_SECRET / ENCRYPT_KEY
npm install                          # postinstall 自动生成 7 个 Prisma Client
npm run db:init                      # 7 个 SQLite 库 db push + FTS5 迁移
npm run db:seed                      # admin/editor/auditor、权限、配置、站点栏目、内容模型、敏感词、示例内容

npm run dev:server                   # API：http://localhost:3000/api/v1
npm run dev:web                      # Web：http://localhost:5173（代理 /api 与 /files）
```

- 默认账号：`admin` / `Admin@123456`（另含 `editor`、`auditor`，密码相同；首次登录请改密）
- 健康检查：`http://localhost:3000/api/v1/health`（7 个库可达 + 媒体目录可写）
- 契约文件：`packages/contracts/openapi/*.yaml`（8 个），`npm run contract:lint` / `generate:sdk`
- 验证命令：`npm run verify`（契约 + 类型检查 + Lint + 单测）或 `npm run build`
- 生产部署（Docker Compose / PM2 + Nginx）、环境变量、备份恢复：见 [react-nestjs-content/README.md](react-nestjs-content/README.md)

---

## 五、子项目核心能力

### 5.1 nextjs-content（全栈基线）

- **内容生产**：富文本 / Markdown 编辑、栏目动态字段、草稿自动保存、版本快照与 diff 回滚、批量操作、FTS5 全文检索
- **审核发布**：栏目级多步骤审核流程（ANY 或签 / ALL 会签）、敏感词扫描、状态机约束、WEB/APP/MINI/H5 多渠道发布、定时发布与下线、失败指数退避重试
- **运营支撑**：媒体库（MIME + magic number 校验、sharp 重编码、引用追踪）、推荐位、评论审核、统计看板与 Excel 导出、站内通知、操作日志
- **系统与安全**：RBAC 权限码 + 数据权限双重校验、系统配置热刷新、开放 API（HMAC-SHA256 签名、AES-256-GCM 密钥加密、令牌桶限流、ETag 缓存）
- **工程化**：TypeScript strict、Zod 校验、Vitest 单元测试、Playwright E2E、pino 日志、PM2 双进程部署

### 5.2 vue3-nestjs-content（前后端分离）

- **内容生产**：动态内容模型与字段（文本/富文本/图片/视频/日期/下拉/关联）、WangEditor 与 md-editor-v3 双编辑器、草稿自动保存、内容复制、批量操作、Excel/Word 导入与 Excel 导出、PC/移动端预览
- **审核发布**：按「栏目 → 模型 → 默认」匹配审核流程，节点支持会签 SIGN / 或签 OR、角色或指定审批人、超时提醒；超级管理员可代审任一节点；WEB/APP/MINI/H5/THIRD 五渠道适配器、定时发布、下线、失败指数退避重试（最多 3 次）
- **运营支撑**：媒体库（magic number 校验、sharp 压缩与水印、引用追踪）、推荐位（手工 / 规则填充）、标签与分类树、评论与举报处理、统计看板（生产/质量/运营/效率/资源五个维度 + Excel 导出）
- **权限与安全**：JWT 双令牌（access 2h / refresh 7d）+ 图形验证码 + 登录失败 5 次锁定 15 分钟；76 个权限码（菜单 + 按钮）+ 数据范围 ALL/SITE/CATEGORY/SELF；富文本入库前 `sanitize-html` 清洗；系统配置 AES-256-GCM 加密存储
- **开放与运维**：开放 API（`X-App-Key` / `X-Timestamp` / `X-Sign`，HMAC-SHA256 签名 + 时间窗 + 每分钟限流）、Swagger 文档、健康检查、操作日志、站内信/邮件/短信通知适配器、cron 定时任务（发布、重试、审核超时、清理与备份）
- **工程化**：TypeScript strict、NestJS 分层（Controller / Guard / Interceptor / Service）、zod 动态字段校验、SQLite WAL + 事务 + 幂等 cron、Jest 22 个后端单测 + Vitest 前端单测、Docker Compose 与 PM2 部署文件

### 5.3 react-nestjs-content（Monorepo 多库）

- **架构约束**：npm workspaces（`apps/*`、`libs/*`、`packages/*`）；7 个业务库各自一份 Prisma schema 与独立 Client，连接初始化执行 `WAL / busy_timeout / synchronous / foreign_keys`，写操作经 p-queue 串行化，跨模块只走 Outbox 事件
- **契约优先**：`packages/contracts/openapi` 8 个 yaml 为接口唯一事实来源，Spectral 校验 + Orval 生成链路可用；前端使用镜像契约的手写 typed API 层，统一 axios 拦截器负责解包、401 单飞刷新与 `messageKey` 国际化
- **内容生产**：动态内容模型与字段、富文本（后端 `sanitize-html` 白名单清洗）、状态机唯一出口、草稿与版本（diff / 回滚）、AC 自动机敏感词热重建、FTS5 检索
- **审核发布**：多节点审核（会签 / 或签 / 超时处理，支持移动端审批）、站点与栏目树（物化路径 + 防环移动）、WEB/APP/MINIAPP/H5 四渠道发布 + THIRD_PARTY 占位、失败退避重试与下线、推荐位管理
- **运营支撑**：媒体库（魔数校验、sharp 缩略图/水印、分片上传、引用保护 409）、评论与举报、站内通知（INBOX 真实 + EMAIL/SMS 占位）、埋点看板、CSV/XLSX 报表、系统配置 AES-256-GCM 加密与变更事件
- **权限与安全**：JWT（15 分钟）+ Refresh Token 轮换（sha256 入库 + HttpOnly Cookie）、登录失败锁定与 90 天密码策略、权限码 + 数据范围 ALL/SITE/CATEGORY/SELF、操作日志、OIDC 预留
- **运维**：`libs/scheduler` 统一承担任务轮询、Outbox 投递（5s）、审核超时、每日清理与每 6 小时 `VACUUM INTO` 备份；健康检查聚合 7 库；Docker Compose（cms-server + nginx）与 PM2 方案、`restore.sh` 恢复脚本
- **工程化**：TypeScript strict、zod 校验、Jest 单测、ESLint、Spectral、统一响应包络与错误码分段、pino + traceId

---

## 六、文档索引

| 文档 | 位置 | 说明 |
|---|---|---|
| 仓库总览与版本信息 | [README.md](README.md) | 本文件 |
| nextjs-content 使用与部署文档 | [nextjs-content/README.md](nextjs-content/README.md) | 功能特性、技术栈、目录结构、快速开始、开放 API、生产部署、安全说明、常见问题 |
| vue3-nestjs-content 使用与部署文档 | [vue3-nestjs-content/README.md](vue3-nestjs-content/README.md) | 同上，另含前后端分离架构说明、环境变量表、PM2/Nginx 与 Docker Compose 两种部署方式 |
| react-nestjs-content 使用与部署文档 | [react-nestjs-content/README.md](react-nestjs-content/README.md) | Monorepo 结构、7 库说明、契约与 SDK、脚本清单、部署与备份恢复、已确认的架构决策 |
| 开放接口在线文档 | 启动后访问 `/api-docs` | nextjs-content 与 vue3-nestjs-content 提供；react-nestjs-content 以 OpenAPI 文件为准 |
| 开源协议 | [LICENSE](LICENSE) | MIT License |

---

## 七、版本规划

| 计划版本 | 范围 | 说明 |
|---|---|---|
| v0.1.x | 仓库基建 | 仓库结构、根文档、开源协议、子项目占位 |
| v0.2.x | vue3-nestjs-content 落地 | 前后端分离架构首个完整可运行版本 |
| v0.3.x | react-nestjs-content 落地 | Monorepo 多库架构首个完整可运行版本（当前） |
| v1.x | 各子项目迭代 | react-nestjs-content：OIDC 联调、媒体/评论/推荐位实测、Supertest 与 Playwright 测试体系 |
| 待定 | 第四个子项目 | 框架与范围确定后补充 |

---

## 八、贡献

1. Fork 本仓库并创建特性分支：`git checkout -b feature/your-feature`
2. 提交前确保通过类型检查与单元测试（在对应子项目目录下执行）：

   ```powershell
   # nextjs-content
   cd nextjs-content
   npm run typecheck; npm test

   # vue3-nestjs-content（前端与后端分别验证）
   cd vue3-nestjs-content/server
   npm run lint; npm run typecheck; npm test
   cd ../web
   npm run lint; npm run typecheck; npm run test

   # react-nestjs-content（根目录一次覆盖全部工作区）
   cd react-nestjs-content
   npm run verify          # 契约校验 + 类型检查 + Lint + 单测
   npm run build           # 后端 tsc + 前端 vite build
   ```

3. 提交 Pull Request，说明变更内容与验证方式

请勿在提交中包含任何真实密钥、数据库文件、上传文件与日志文件。

---

## 九、许可证

本项目基于 [MIT License](LICENSE) 开源。
