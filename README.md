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
├── doc/                     # 文档体系：需求 / 技术选型 / 详细设计
│   ├── 10-需求文档/          # 业务需求文档（三个子项目共用）
│   ├── 20-技术文档/          # 三套技术组合的选型清单
│   └── 30-设计文档/          # 三个子项目的详细设计文档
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

> 各子项目的功能说明、部署与使用文档见对应目录下的 `README.md`；三套技术组合的选型差异见 [3.4 技术选型对照](#34-技术选型对照)。

---

## 三、需求基线与文档体系

三个子项目面向**同一套业务需求与技术约束**：`doc/` 目录沉淀「需求 → 选型 → 设计」三层文档，代码实现以对应详细设计为蓝本，各子项目 `README.md` 提供运行、部署与已知限制说明。横向对比时建议先读需求与选型，再看设计文档如何按各自技术栈落地。

### 3.1 文档体系

| 层级 | 文档 | 内容概要 |
|---|---|---|
| 需求层 | [内容管理系统（CMS）业务需求文档](doc/10-需求文档/内容管理系统（CMS）业务需求文档.md) | 项目背景与目标、10 个功能域的需求条目、性能/安全/兼容/扩展/维护指标、数据实体与保留要求、接口需求、验收标准、P0/P1/P2 优先级 |
| 选型层 | [技术选型](doc/20-技术文档/技术选型.md) | 三套组合（Next.js 全栈 / Vue3 + NestJS / React + NestJS）的简化说明与标准选型清单 |
| 设计层 | [nextjs-content 详细设计](doc/30-设计文档/nextjs-content详细设计.md) | 技术选型定稿、系统架构、Prisma 数据模型、认证与权限、模块设计、关键技术实现要点、接口清单、测试与验收 |
| 设计层 | [vue3-nestjs-content 详细设计](doc/30-设计文档/vue3-nestjs-content详细设计.md) | 技术定稿与部署拓扑、分层架构与后端模块清单、完整 Prisma Schema、16 个核心模块、前端与接口设计、非功能落地与部署运维 |
| 设计层 | [react-nestjs-content 详细设计](doc/30-设计文档/react-nestjs-content详细设计.md) | 技术基线、Monorepo 模块边界与 7 库划分、认证与权限、内容/发布/媒体/互动/统计/配置各模块、OpenAPI 契约、测试与里程碑 |

阅读顺序建议：需求文档 → 技术选型 → 目标子项目详细设计 → 该子项目 `README.md`。

### 3.2 需求基线（摘要）

| 需求域 | 关键要求 | 优先级 |
|---|---|---|
| 内容创作（2.1） | 内容类型与自定义模型（字段可配置）、富文本/Markdown 双模式、SEO 与内容属性、批量操作与导入导出、草稿与版本管理 | P0 |
| 内容审核（2.2） | 按栏目/类型差异化多级流程、会签/或签、待办与审核意见、超时提醒、敏感词与图片 AI 审核 | P0 / P1 / P2 |
| 内容发布（2.3） | 即时/定时/自动发布、多渠道状态追踪与失败重试、下线撤回、站点与栏目树、推荐位 | P0 / P1 |
| 媒体资源（2.4） | 统一存储与分类、分片上传、引用关系与删除保护、裁剪压缩、对象存储对接 | P0 |
| 标签与分类（2.5） | 标签合并与使用统计、多级分类与迁移 | P0 |
| 评论与互动（2.6） | 评论审核模式可配置、回复/屏蔽/删除、举报处理、敏感评论过滤 | P2 |
| 用户与权限（2.7） | 用户与角色、菜单 + 按钮权限码、数据范围隔离、全量操作日志与导出 | P0 |
| 统计与分析（2.8） | 生产/质量/运营/效率/资源五个维度、报表导出、可视化看板 | P1 |
| 系统配置（2.9） | 站点、存储、第三方服务、通知、敏感词、审核流程模板、系统参数 | P1 |
| 消息通知（2.10） | 审核与发布结果通知，站内信 + 邮件 + 短信多通道 | P1 |

### 3.3 非功能基线

| 类别 | 需求指标 |
|---|---|
| 性能 | 常规操作 ≤2 秒、复杂查询 ≤5 秒；单条发布 ≤3 秒、批量 100 条 ≤30 秒；200+ 编辑并发在线；10MB 图片上传 ≤5 秒；可用性 ≥99.9% |
| 安全 | 账号密码 + 验证码；密码复杂度与失败锁定；全站 HTTPS；敏感数据加密存储；审计日志 ≥180 天；XSS / SQL 注入 / CSRF / 上传类型校验 |
| 兼容 | Chrome、Edge、Firefox、Safari 最近两个大版本；≥1366×768；核心审批支持移动端 H5 |
| 扩展 | 内容模型、审核流程、发布渠道可配置与插件化；提供开放 API；可演进微服务 |
| 维护 | 日志分级、健康检查、配置热更新、备份恢复（RPO ≤1 小时、RTO ≤4 小时） |

三个子项目均以 SQLite 单机部署为落地形态，上述指标是设计目标，实际容量与压测边界见各子项目 README 的「已知限制」章节。

### 3.4 技术选型对照

| 维度 | 组合 1 → nextjs-content | 组合 2 → vue3-nestjs-content | 组合 3 → react-nestjs-content |
|---|---|---|---|
| 形态 | 全栈单体（App Router + Route Handlers） | 前后端分离（NestJS API + Vue SPA） | npm workspaces Monorepo（NestJS 单进程 + React SPA） |
| 前端 | React 18 + Tailwind CSS + 手写 shadcn 风格组件 | Vue 3 + Ant Design Vue 4 + Pinia + Vue Router | React 18 + Ant Design 5 + TanStack Query + Zustand + react-i18next |
| 后端 | Route Handlers + Server Actions | NestJS 10（Controller / Guard / Service） | NestJS 10（9 个 lib + 7 个 PrismaClient，按业务分库） |
| 数据 | Prisma 6 + SQLite（WAL） | Prisma 5 + SQLite（WAL + 事务） | Prisma 5 多 datasource + 7 个 SQLite 库 + FTS5 |
| 认证 | Auth.js v5 Credentials + JWT | JWT 双令牌 + Passport | Passport（JWT + Local + OIDC）+ Refresh Token 轮换 |
| 富文本 | TipTap 2 | WangEditor 5 + md-editor-v3 | Tiptap + ByteMD |
| 定时任务 | 独立 Worker 进程（node-cron + 任务表） | `@nestjs/schedule` cron | `libs/scheduler`（10s 轮询 + Outbox + setTimeout 精准触发） |
| 文件与图片 | 本地 `public/uploads` + sharp（Storage Adapter） | 本地磁盘 `uploads/` + sharp（STORAGE_ADAPTER） | 本地 media + sharp（StorageAdapter、分片上传） |
| 契约与文档 | OpenAPI JSON + Swagger UI（`/api-docs`） | `@nestjs/swagger` | OpenAPI 3.1 contract-first + Spectral + Orval |
| 测试 | Vitest + Playwright | Jest（后端）+ Vitest（前端） | Jest（5 套件 / 19 用例） |
| 部署 | PM2（web + worker 双进程） | PM2 + Nginx 或 Docker Compose | Docker Compose（Nginx + cms-server）或 PM2 + Nginx |

### 3.5 设计文档与代码落点

| 子项目 | 详细设计 | 代码目录 | 落地说明 |
|---|---|---|---|
| nextjs-content | [设计文档](doc/30-设计文档/nextjs-content详细设计.md) | [nextjs-content/](nextjs-content/) | 全栈单体 + 独立 Worker 与设计一致；认证为 Auth.js 本地账号，按设计**不对接外部 SSO**；Playwright E2E 用例已提供，需本地安装 Chromium 后执行 |
| vue3-nestjs-content | [设计文档](doc/30-设计文档/vue3-nestjs-content详细设计.md) | [vue3-nestjs-content/](vue3-nestjs-content/) | 22 个后端模块、24 个前端页面落地；SSO、AI 图片审核、短信为适配器预留（Mock）；对象存储经 StorageAdapter 留口 |
| react-nestjs-content | [设计文档](doc/30-设计文档/react-nestjs-content详细设计.md) | [react-nestjs-content/](react-nestjs-content/) | 7 个独立库、7 个 PrismaClient、Outbox + scheduler 已落地；设计中的 CASL、Orval SDK 未接入（改为自研 `PermissionsGuard` + 手写 typed API 层）；OIDC 策略已实现未做真实 IdP 联调；Playwright 与 k6 压测未落地 |

> 设计文档中的对象存储、AI 图片审核、真实 SSO、邮件与短信通道，在三个子项目中均以适配器/占位形式预留（对应需求文档 P2 增强项），接入方式与当前限制见各子项目 README。

---

## 四、版本信息

### 仓库版本

| 项 | 值 |
|---|---|
| 仓库版本 | v0.4.0 |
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

## 五、快速开始

三个子项目互相独立，按需进入其中一个目录启动即可；文档体系见第三章，版本信息见第四章。

### 5.1 nextjs-content（v1.0.0）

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

### 5.2 vue3-nestjs-content（v1.0.0）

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

### 5.3 react-nestjs-content（v1.0.0）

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

## 六、子项目核心能力

### 6.1 nextjs-content（全栈基线）

> 详细设计：[doc/30-设计文档/nextjs-content详细设计.md](doc/30-设计文档/nextjs-content详细设计.md)

- **内容生产**：富文本 / Markdown 编辑、栏目动态字段、草稿自动保存、版本快照与 diff 回滚、批量操作、FTS5 全文检索
- **审核发布**：栏目级多步骤审核流程（ANY 或签 / ALL 会签）、敏感词扫描、状态机约束、WEB/APP/MINI/H5 多渠道发布、定时发布与下线、失败指数退避重试
- **运营支撑**：媒体库（MIME + magic number 校验、sharp 重编码、引用追踪）、推荐位、评论审核、统计看板与 Excel 导出、站内通知、操作日志
- **系统与安全**：RBAC 权限码 + 数据权限双重校验、系统配置热刷新、开放 API（HMAC-SHA256 签名、AES-256-GCM 密钥加密、令牌桶限流、ETag 缓存）
- **工程化**：TypeScript strict、Zod 校验、Vitest 单元测试、Playwright E2E、pino 日志、PM2 双进程部署

### 6.2 vue3-nestjs-content（前后端分离）

> 详细设计：[doc/30-设计文档/vue3-nestjs-content详细设计.md](doc/30-设计文档/vue3-nestjs-content详细设计.md)

- **内容生产**：动态内容模型与字段（文本/富文本/图片/视频/日期/下拉/关联）、WangEditor 与 md-editor-v3 双编辑器、草稿自动保存、内容复制、批量操作、Excel/Word 导入与 Excel 导出、PC/移动端预览
- **审核发布**：按「栏目 → 模型 → 默认」匹配审核流程，节点支持会签 SIGN / 或签 OR、角色或指定审批人、超时提醒；超级管理员可代审任一节点；WEB/APP/MINI/H5/THIRD 五渠道适配器、定时发布、下线、失败指数退避重试（最多 3 次）
- **运营支撑**：媒体库（magic number 校验、sharp 压缩与水印、引用追踪）、推荐位（手工 / 规则填充）、标签与分类树、评论与举报处理、统计看板（生产/质量/运营/效率/资源五个维度 + Excel 导出）
- **权限与安全**：JWT 双令牌（access 2h / refresh 7d）+ 图形验证码 + 登录失败 5 次锁定 15 分钟；76 个权限码（菜单 + 按钮）+ 数据范围 ALL/SITE/CATEGORY/SELF；富文本入库前 `sanitize-html` 清洗；系统配置 AES-256-GCM 加密存储
- **开放与运维**：开放 API（`X-App-Key` / `X-Timestamp` / `X-Sign`，HMAC-SHA256 签名 + 时间窗 + 每分钟限流）、Swagger 文档、健康检查、操作日志、站内信/邮件/短信通知适配器、cron 定时任务（发布、重试、审核超时、清理与备份）
- **工程化**：TypeScript strict、NestJS 分层（Controller / Guard / Interceptor / Service）、zod 动态字段校验、SQLite WAL + 事务 + 幂等 cron、Jest 22 个后端单测 + Vitest 前端单测、Docker Compose 与 PM2 部署文件

### 6.3 react-nestjs-content（Monorepo 多库）

> 详细设计：[doc/30-设计文档/react-nestjs-content详细设计.md](doc/30-设计文档/react-nestjs-content详细设计.md)

- **架构约束**：npm workspaces（`apps/*`、`libs/*`、`packages/*`）；7 个业务库各自一份 Prisma schema 与独立 Client，连接初始化执行 `WAL / busy_timeout / synchronous / foreign_keys`，写操作经 p-queue 串行化，跨模块只走 Outbox 事件
- **契约优先**：`packages/contracts/openapi` 8 个 yaml 为接口唯一事实来源，Spectral 校验 + Orval 生成链路可用；前端使用镜像契约的手写 typed API 层，统一 axios 拦截器负责解包、401 单飞刷新与 `messageKey` 国际化
- **内容生产**：动态内容模型与字段、富文本（后端 `sanitize-html` 白名单清洗）、状态机唯一出口、草稿与版本（diff / 回滚）、AC 自动机敏感词热重建、FTS5 检索
- **审核发布**：多节点审核（会签 / 或签 / 超时处理，支持移动端审批）、站点与栏目树（物化路径 + 防环移动）、WEB/APP/MINIAPP/H5 四渠道发布 + THIRD_PARTY 占位、失败退避重试与下线、推荐位管理
- **运营支撑**：媒体库（魔数校验、sharp 缩略图/水印、分片上传、引用保护 409）、评论与举报、站内通知（INBOX 真实 + EMAIL/SMS 占位）、埋点看板、CSV/XLSX 报表、系统配置 AES-256-GCM 加密与变更事件
- **权限与安全**：JWT（15 分钟）+ Refresh Token 轮换（sha256 入库 + HttpOnly Cookie）、登录失败锁定与 90 天密码策略、权限码 + 数据范围 ALL/SITE/CATEGORY/SELF、操作日志、OIDC 预留
- **运维**：`libs/scheduler` 统一承担任务轮询、Outbox 投递（5s）、审核超时、每日清理与每 6 小时 `VACUUM INTO` 备份；健康检查聚合 7 库；Docker Compose（cms-server + nginx）与 PM2 方案、`restore.sh` 恢复脚本
- **工程化**：TypeScript strict、zod 校验、Jest 单测、ESLint、Spectral、统一响应包络与错误码分段、pino + traceId

---

## 七、文档索引

| 文档 | 位置 | 说明 |
|---|---|---|
| 仓库总览与版本信息 | [README.md](README.md) | 本文件 |
| 业务需求文档 | [doc/10-需求文档/内容管理系统（CMS）业务需求文档.md](doc/10-需求文档/内容管理系统（CMS）业务需求文档.md) | 10 个功能域的需求条目、非功能指标、数据实体与保留要求、接口需求、验收标准与 P0/P1/P2 优先级 |
| 技术选型说明 | [doc/20-技术文档/技术选型.md](doc/20-技术文档/技术选型.md) | 三套技术组合的简化说明与标准选型清单 |
| nextjs-content 详细设计 | [doc/30-设计文档/nextjs-content详细设计.md](doc/30-设计文档/nextjs-content详细设计.md) | 系统架构、Prisma 数据模型、认证权限、模块设计、关键技术实现、接口清单、测试与验收 |
| vue3-nestjs-content 详细设计 | [doc/30-设计文档/vue3-nestjs-content详细设计.md](doc/30-设计文档/vue3-nestjs-content详细设计.md) | 部署拓扑、分层架构与模块清单、完整 Prisma Schema、16 个核心模块、前端与接口设计、部署运维 |
| react-nestjs-content 详细设计 | [doc/30-设计文档/react-nestjs-content详细设计.md](doc/30-设计文档/react-nestjs-content详细设计.md) | 技术基线、模块边界与 7 库划分、各业务模块设计、OpenAPI 契约、测试与里程碑 |
| nextjs-content 使用与部署文档 | [nextjs-content/README.md](nextjs-content/README.md) | 功能特性、技术栈、目录结构、快速开始、开放 API、生产部署、安全说明、常见问题 |
| vue3-nestjs-content 使用与部署文档 | [vue3-nestjs-content/README.md](vue3-nestjs-content/README.md) | 同上，另含前后端分离架构说明、环境变量表、PM2/Nginx 与 Docker Compose 两种部署方式 |
| react-nestjs-content 使用与部署文档 | [react-nestjs-content/README.md](react-nestjs-content/README.md) | Monorepo 结构、7 库说明、契约与 SDK、脚本清单、部署与备份恢复、已确认的架构决策 |
| 开放接口在线文档 | 启动后访问 `/api-docs` | nextjs-content 与 vue3-nestjs-content 提供；react-nestjs-content 以 OpenAPI 文件为准 |
| 开源协议 | [LICENSE](LICENSE) | MIT License |

---

## 八、版本规划

| 计划版本 | 范围 | 说明 |
|---|---|---|
| v0.1.x | 仓库基建 | 仓库结构、根文档、开源协议、子项目占位 |
| v0.2.x | vue3-nestjs-content 落地 | 前后端分离架构首个完整可运行版本 |
| v0.3.x | react-nestjs-content 落地 | Monorepo 多库架构首个完整可运行版本 |
| v0.4.x | 文档体系完善 | 需求文档、技术选型与三份详细设计入库，README 增补需求基线、非功能基线与设计落点（当前） |
| v1.x | 各子项目迭代 | react-nestjs-content：OIDC 联调、媒体/评论/推荐位实测、Supertest 与 Playwright 测试体系 |
| 待定 | 第四个子项目 | 框架与范围确定后补充 |

---

## 九、贡献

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

## 十、许可证

本项目基于 [MIT License](LICENSE) 开源。
