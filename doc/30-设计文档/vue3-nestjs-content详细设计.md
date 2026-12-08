# Vue 3 + NestJS 内容管理系统（CMS）详细设计文档 V2.0

> 技术栈：Vue 3 + Ant Design Vue + WangEditor + NestJS + Prisma + SQLite
> 部署：单机部署 | 认证：JWT 本地登录（SSO 接口预留） | 定时：@nestjs/schedule

---

## 一、技术选型定稿

### 1.1 最终技术栈

| 层次 | 技术 | 版本建议 | 说明 |
|------|------|----------|------|
| 前端框架 | Vue 3 + TypeScript | 3.4+ | 组合式 API + `<script setup>` |
| 前端构建 | Vite | 5.x | |
| **UI 组件库** | **Ant Design Vue** | 4.x | 后台管理主 UI |
| 富文本编辑器 | **WangEditor** | 5.x | 图文混排、表格、代码块、视频嵌入 |
| Markdown 编辑器 | md-editor-v3 | 4.x | Markdown 模式 |
| 前端状态 | Pinia | 2.x | auth/permission/app |
| 前端路由 | Vue Router | 4.x | 动态路由 |
| 前端请求 | Axios | 1.x | 拦截器统一处理 |
| 图表 | ECharts + vue-echarts | 5.x | 数据看板 |
| 图片裁剪 | vue-cropper | 1.x | 封面/媒体裁剪 |
| 后端框架 | NestJS | 10.x | 模块化 + DI |
| ORM | **Prisma** | 5.x | 类型安全、迁移友好 |
| 数据库 | **SQLite** | 3.x | 单机文件库，WAL 模式 |
| 认证 | JWT + Passport | | access + refresh |
| 定时任务 | **@nestjs/schedule** | 4.x | cron |
| 文件存储 | **本地磁盘** | | `uploads/`，存储适配器接口预留 |
| 邮件 | **nodemailer** | 6.x | |
| 短信 | **接口预留（Mock）** | | SmsChannel 空实现 |
| 敏感词 | **AC 自动机（内存）** | | 自研 utils |
| AI 图片审核 | **适配器接口预留（Mock）** | | AiAuditAdapter |
| SSO | **JWT 本地登录 + OIDC/SAML 适配器预留** | | 本期 Mock |
| API 文档 | @nestjs/swagger | 7.x | OpenAPI 3.0 |
| 后端测试 | **Jest** | 29.x | 单测 + e2e（supertest） |
| 前端测试 | **Vitest** | 1.x | 组件/工具单测 |
| 日志 | nestjs-pino / winston | | 分级日志 |
| 部署 | 单机（Docker Compose 或 PM2） | | SQLite 文件卷持久化 |

### 1.2 部署拓扑（单机）

```
┌──────────────────────────────────────────────┐
│  单机服务器                                    │
│  ┌────────────────┐   ┌────────────────────┐ │
│  │ Nginx          │──▶│ 前端静态资源 dist   │ │
│  │ (HTTPS/反代)   │   └────────────────────┘ │
│  │                │──▶│ NestJS (:3000)      │ │
│  └────────────────┘   │  ├─ SQLite file     │ │
│                       │  └─ uploads/ (卷)    │ │
│                       └────────────────────┘ │
└──────────────────────────────────────────────┘
```

- 进程管理：PM2（或 Docker Compose 单容器 + volume）。
- SQLite 开启 WAL 模式提升并发读；写操作通过 Prisma 事务串行化。
- 备份：定时 `sqlite3 .backup` 到备份目录（RPO≤1h）；上传目录定期 rsync。

---

## 二、总体架构

### 2.1 分层架构

```
┌─────────────────────────────────────────────────────┐
│ 前端 SPA（Vue3 + Ant Design Vue + WangEditor）        │
│  ├─ 管理后台（编辑/审核/运营/管理员/分析师）           │
│  └─ 移动端 H5（核心审批）                              │
└──────────────────────┬──────────────────────────────┘
                       │ HTTPS / REST（JWT）
┌──────────────────────▼──────────────────────────────┐
│ NestJS 单体模块化                                     │
│ 接入层 Controller/Guard/Interceptor/Filter/Pipe       │
│ 业务层 各 Module Service                              │
│ 数据层 PrismaService + Repository                     │
│ 基础设施 Storage/Notify/AiAudit/Scheduler             │
│ 横切 Auth/RBAC/Log/Config/Health                      │
└──────────────────────┬──────────────────────────────┘
                       │ Prisma Client
┌──────────────────────▼──────────────────────────────┐
│ SQLite（WAL）+ 本地 uploads/ 目录                     │
└─────────────────────────────────────────────────────┘
```

### 2.2 后端模块清单（定稿）

| 模块 | 职责 | 优先级 |
|------|------|--------|
| `AuthModule` | JWT 登录、验证码、SSO 适配器预留 | P0 |
| `UserModule` | 用户、部门、角色分配 | P0 |
| `RoleModule` / `PermissionModule` | 角色权限、数据权限 | P0 |
| `ContentModule` | 内容 CRUD、批量、导入导出、预览 | P0 |
| `ContentModelModule` | 内容模型与动态字段 | P0 |
| `VersionModule` | 版本、diff、回滚 | P1 |
| `AuditModule` | 审核流程、审核记录 | P0 |
| `SensitiveWordModule` | 敏感词库 + AC 自动机 | P1 |
| `PublishModule` | 发布、渠道适配器、定时、重试、下线 | P0 |
| `SiteModule` / `CategoryModule` | 站点、栏目树 | P0 |
| `RecommendModule` | 推荐位 | P1 |
| `MediaModule` | 媒体、上传、引用、图片处理 | P0 |
| `TagModule` / `ClassificationModule` | 标签、分类 | P1 |
| `CommentModule` | 评论互动 | P2 |
| `StatsModule` | 统计、看板、报表 | P1 |
| `ConfigModule` | 系统配置 | P1 |
| `NotifyModule` | 站内信/邮件/短信（Mock） | P1 |
| `OperationLogModule` | 操作日志 | P0 |
| `OpenApiModule` | 开放接口、AppKey、限流 | P2 |
| `HealthModule` | 健康检查 | P0 |
| `SchedulerModule` | 定时任务 | P0 |

### 2.3 后端目录结构

```
server/
├─ prisma/
│  ├─ schema.prisma
│  ├─ migrations/
│  └─ seed.ts
├─ src/
│  ├─ main.ts
│  ├─ app.module.ts
│  ├─ common/
│  │  ├─ decorators/    @CurrentUser @Perm @Log @DataScope
│  │  ├─ guards/        JwtGuard PermGuard DataScopeGuard OpenApiGuard
│  │  ├─ interceptors/  TransformInterceptor LogInterceptor
│  │  ├─ filters/       HttpExceptionFilter
│  │  ├─ pipes/         ValidationPipe（全局）
│  │  └─ utils/         ac-automaton.ts / tree.ts / pagination.ts / crypto.ts
│  ├─ config/           configuration.ts（@nestjs/config）
│  ├─ prisma/           prisma.service.ts
│  ├─ infra/
│  │  ├─ storage/       StorageAdapter + LocalStorageAdapter
│  │  ├─ notify/        InboxChannel EmailChannel SmsChannel(Mock)
│  │  ├─ ai-audit/      AiAuditAdapter + MockAiAuditAdapter
│  │  └─ sso/           SsoAdapter + MockSsoAdapter（OIDC/SAML 预留）
│  ├─ modules/          上述模块
│  └─ scheduler/        scheduler.module.ts（cron 注册）
├─ test/                Jest e2e
├─ uploads/             （运行时生成，Docker volume）
└─ .env
```

### 2.4 前端目录结构

```
web/
├─ src/
│  ├─ main.ts
│  ├─ App.vue
│  ├─ router/           路由 + 动态路由守卫
│  ├─ stores/           auth / permission / app
│  ├─ api/              按模块封装（content.ts / audit.ts ...）
│  ├─ layouts/          BasicLayout（侧边菜单）/ MobileLayout
│  ├─ views/
│  │  ├─ login/
│  │  ├─ dashboard/     数据看板（ECharts）
│  │  ├─ content/       列表 / 编辑 / 版本 / 预览 / 导入导出
│  │  ├─ audit/         待审核 / 审核详情 / 审核历史 / 敏感词
│  │  ├─ publish/       发布管理 / 发布日志
│  │  ├─ site/ category/ recommend/
│  │  ├─ media/ tag/ classification/ comment/
│  │  ├─ stats/
│  │  ├─ system/        用户 / 角色 / 权限 / 配置 / 日志
│  │  └─ mobile/        移动端审批
│  ├─ components/
│  │  ├─ RichEditor/    WangEditor 封装（图片上传/裁剪/水印）
│  │  ├─ MarkdownEditor/
│  │  ├─ DynamicForm/   按 ContentModelField 渲染
│  │  ├─ ProTable/      查询表单+分页+批量
│  │  ├─ ImageUpload/
│  │  ├─ TreeSelect/
│  │  └─ PreviewFrame/  iframe + 设备切换
│  ├─ directives/       v-perm
│  ├─ utils/            request.ts / auth.ts / format.ts
│  └─ styles/
├─ tests/               Vitest
└─ vite.config.ts
```

---

## 三、数据库设计（Prisma + SQLite）

### 3.1 SQLite 适配约定

- 枚举用 `String` + 应用层常量（`src/common/constants/status.ts`）。
- JSON 用 `String` 存文本，Service 层 `JSON.parse/stringify`（封装 `JsonField` 工具）。
- 主键 `String @id @default(cuid())`。
- 软删除统一 `deletedAt DateTime?`，查询默认过滤。
- 日期 `DateTime`；金额/权重 `Int`。
- 开启 WAL：`PRAGMA journal_mode=WAL;`（Prisma 初始化后执行）。
- 并发写：批量操作使用 `prisma.$transaction` 串行。

### 3.2 Prisma Schema（核心，完整版）

```prisma
generator client { provider = "prisma-client-js" }
datasource db {
  provider = "sqlite"
  url      = env("DATABASE_URL") // file:./dev.db
}

// ---------- 用户与权限 ----------
model User {
  id           String    @id @default(cuid())
  username     String    @unique
  passwordHash String
  nickname     String?
  email        String?
  phone        String?
  status       String    @default("ACTIVE")   // ACTIVE/DISABLED/LOCKED
  failCount    Int       @default(0)
  lockedUntil  DateTime?
  departmentId String?
  department   Department? @relation(fields: [departmentId], references: [id])
  roles        UserRole[]
  siteScopes   UserSiteScope[]
  catScopes    UserCategoryScope[]
  createdAt    DateTime  @default(now())
  updatedAt    DateTime  @updatedAt
  deletedAt    DateTime?
  @@index([status])
  @@index([departmentId])
}

model Department {
  id       String  @id @default(cuid())
  name     String
  parentId String?
  users    User[]
}

model Role {
  id          String   @id @default(cuid())
  name        String   @unique
  code        String   @unique
  dataScope   String   @default("SELF")  // ALL/SITE/CATEGORY/SELF
  description String?
  users       UserRole[]
  perms       RolePermission[]
  createdAt   DateTime @default(now())
}

model Permission {
  id       String @id @default(cuid())
  code     String @unique   // content:create ...
  name     String
  type     String           // MENU/BUTTON/API
  parentId String?
  sort     Int    @default(0)
  roles    RolePermission[]
}

model UserRole        { userId String; roleId String; @@id([userId, roleId]) }
model RolePermission  { roleId String; permissionId String; @@id([roleId, permissionId]) }
model UserSiteScope   { userId String; siteId String; @@id([userId, siteId]) }
model UserCategoryScope { userId String; categoryId String; @@id([userId, categoryId]) }

// ---------- 站点与栏目 ----------
model Site {
  id         String   @id @default(cuid())
  name       String
  code       String   @unique
  domain     String?
  status     String   @default("ACTIVE")
  config     String?  // JSON
  categories Category[]
  createdAt  DateTime @default(now())
}

model ContentModel {
  id          String   @id @default(cuid())
  name        String
  code        String   @unique
  description String?
  fields      ContentModelField[]
  categories  Category[]
  contents    Content[]
}

model ContentModelField {
  id           String @id @default(cuid())
  modelId      String
  model        ContentModel @relation(fields: [modelId], references: [id], onDelete: Cascade)
  fieldKey     String
  label        String
  type         String  // text/textarea/richtext/image/video/file/date/select/relation
  required     Boolean @default(false)
  defaultValue String?
  rules        String? // JSON
  options      String? // JSON（select）
  sort         Int     @default(0)
  @@unique([modelId, fieldKey])
}

model Category {
  id        String   @id @default(cuid())
  siteId    String
  site      Site     @relation(fields: [siteId], references: [id])
  parentId  String?
  name      String
  url       String?
  template  String?
  seo       String?  // JSON
  modelId   String?
  model     ContentModel? @relation(fields: [modelId], references: [id])
  sortRule  String   @default("WEIGHT_DESC")
  sort      Int      @default(0)
  status    String   @default("ACTIVE")
  contents  Content[]
  children  Category[] @relation("CategoryTree")
  parent    Category?  @relation("CategoryTree", fields: [parentId], references: [id])
  @@index([siteId, parentId])
}

// ---------- 内容 ----------
model Content {
  id             String   @id @default(cuid())
  siteId         String
  categoryId     String
  category       Category @relation(fields: [categoryId], references: [id])
  modelId        String
  model          ContentModel @relation(fields: [modelId], references: [id])
  title          String
  subtitle       String?
  summary        String?
  coverUrl       String?
  body           String?
  bodyFormat     String   @default("HTML")   // HTML/MARKDOWN
  author         String?
  source         String?
  keywords       String?
  seoTitle       String?
  seoKeywords    String?
  seoDescription String?
  urlAlias       String?
  originalFlag   Boolean  @default(true)
  weight         Int      @default(0)
  topFlag        Boolean  @default(false)
  recommendFlag  Boolean  @default(false)
  status         String   @default("DRAFT")  // DRAFT/PENDING/AUDITING/REJECTED/APPROVED/PUBLISHED/OFFLINE/ARCHIVED
  currentAuditNode String?                    // 当前审核节点标识
  publishMode    String   @default("MANUAL") // MANUAL/SCHEDULED/AUTO
  scheduledAt    DateTime?
  publishedAt    DateTime?
  offlinedAt     DateTime?
  extFields      String?  // JSON 自定义模型字段
  createdBy      String
  updatedBy      String?
  createdAt      DateTime @default(now())
  updatedAt      DateTime @updatedAt
  deletedAt      DateTime?
  versions       ContentVersion[]
  tags           ContentTag[]
  classifications ContentClassification[]
  auditRecords   AuditRecord[]
  publishRecords PublishRecord[]
  comments       Comment[]
  relationsFrom  ContentRelation[] @relation("FromContent")
  relationsTo    ContentRelation[] @relation("ToContent")
  metrics        ContentMetric[]
  @@index([siteId, categoryId, status])
  @@index([status, scheduledAt])
  @@index([publishedAt])
}

model ContentVersion {
  id        String   @id @default(cuid())
  contentId String
  content   Content  @relation(fields: [contentId], references: [id], onDelete: Cascade)
  version   Int
  snapshot  String   // JSON 全量
  createdBy String
  createdAt DateTime @default(now())
  @@unique([contentId, version])
}

model ContentRelation { fromId String; toId String; @@id([fromId, toId]) }

model Tag { id String @id @default(cuid()); name String @unique; contents ContentTag[] }
model ContentTag { contentId String; tagId String; @@id([contentId, tagId]) }

model Classification { id String @id @default(cuid()); name String; parentId String?; sort Int @default(0); contents ContentClassification[] }
model ContentClassification { contentId String; classificationId String; @@id([contentId, classificationId]) }

// ---------- 审核 ----------
model AuditFlow {
  id        String @id @default(cuid())
  name      String
  scopeType String // CATEGORY/MODEL/DEFAULT
  scopeId   String?
  nodes     String // JSON [{node,mode:SIGN|OR,approvers:[...],timeoutHours}]
  createdAt DateTime @default(now())
}

model AuditRecord {
  id        String   @id @default(cuid())
  contentId String
  content   Content  @relation(fields: [contentId], references: [id])
  flowNode  String
  auditorId String
  result    String   // PASS/REJECT
  comment   String?
  createdAt DateTime @default(now())
  @@index([contentId])
}

model AuditTask {
  id         String   @id @default(cuid())
  contentId  String
  flowId     String
  node       String
  mode       String   // SIGN/OR
  approvers  String   // JSON 用户/角色
  approvedBy String?  // JSON 已通过人
  status     String   @default("PENDING") // PENDING/DONE/CANCELLED
  timeoutAt  DateTime?
  createdAt  DateTime @default(now())
  @@index([contentId, status])
  @@index([status, timeoutAt])
}

model SensitiveWord {
  id       String @id @default(cuid())
  word     String @unique
  category String?
  level    String @default("NORMAL") // NORMAL/HIGH
}

// ---------- 发布 ----------
model PublishRecord {
  id         String   @id @default(cuid())
  contentId  String
  content    Content  @relation(fields: [contentId], references: [id])
  channel    String   // WEB/APP/MINI/H5/THIRD
  action     String   @default("PUBLISH") // PUBLISH/OFFLINE
  status     String   // PENDING/SUCCESS/FAILED
  retryCount Int      @default(0)
  message    String?
  operatorId String
  createdAt  DateTime @default(now())
  updatedAt  DateTime @updatedAt
  @@index([contentId, channel])
  @@index([status, retryCount])
}

model ChannelConfig {
  id      String @id @default(cuid())
  code    String @unique  // WEB/APP/...
  name    String
  enabled Boolean @default(true)
  config  String? // JSON
}

// ---------- 推荐位 ----------
model RecommendSlot {
  id       String @id @default(cuid())
  name     String
  siteId   String
  position String
  size     String?
  style    String?
  fillMode String @default("MANUAL") // MANUAL/RULE
  rule     String? // JSON
  startAt  DateTime?
  endAt    DateTime?
  items    RecommendItem[]
}
model RecommendItem { id String @id @default(cuid()); slotId String; contentId String; sort Int @default(0); @@index([slotId]) }

// ---------- 媒体 ----------
model Media {
  id        String   @id @default(cuid())
  name      String
  type      String   // IMAGE/VIDEO/AUDIO/DOC
  url       String
  size      Int
  mimeType  String?
  folder    String?
  tags      String?
  copyright String?
  meta      String?  // JSON 宽高、时长
  createdBy String
  createdAt DateTime @default(now())
  deletedAt DateTime?
  refs      MediaReference[]
}
model MediaReference { id String @id @default(cuid()); mediaId String; refType String; refId String; @@index([mediaId]) }

// ---------- 评论 ----------
model Comment {
  id        String   @id @default(cuid())
  contentId String
  content   Content  @relation(fields: [contentId], references: [id])
  parentId  String?
  userId    String?
  nickname  String?
  body      String
  status    String   @default("PENDING") // PENDING/APPROVED/REJECTED/BLOCKED
  createdAt DateTime @default(now())
  reports   CommentReport[]
}
model CommentReport { id String @id @default(cuid()); commentId String; reason String?; status String @default("PENDING"); comment Comment @relation(fields: [commentId], references: [id]) }

// ---------- 统计 ----------
model ContentMetric {
  id        String   @id @default(cuid())
  contentId String
  content   Content  @relation(fields: [contentId], references: [id])
  date      DateTime
  views     Int      @default(0)
  likes     Int      @default(0)
  comments  Int      @default(0)
  shares    Int      @default(0)
  @@unique([contentId, date])
}

// ---------- 系统 ----------
model OperationLog {
  id        String   @id @default(cuid())
  userId    String?
  username  String?
  ip        String?
  action    String
  target    String?
  before    String?
  after     String?
  createdAt DateTime @default(now())
  @@index([createdAt])
}

model NotifyMessage {
  id        String   @id @default(cuid())
  userId    String
  title     String
  content   String
  channel   String   @default("INBOX")
  readFlag  Boolean  @default(false)
  createdAt DateTime @default(now())
  @@index([userId, readFlag])
}

model SystemConfig { key String @id; value String; group String?; description String?; encrypted Boolean @default(false) }

model OpenApiApp { id String @id @default(cuid()); appKey String @unique; appSecret String; name String; status String @default("ACTIVE"); rateLimit Int @default(60) }
```

### 3.3 Seed 数据

`seed.ts` 初始化：
- 超级管理员 `admin / Admin@123`；
- 默认角色（编辑、审核、运营、管理员、分析师）及权限；
- 默认站点、根栏目；
- 默认内容模型（文章/图文/视频）；
- 默认审核流程（一审→终审）；
- 基础系统配置（上传限制、水印、评论审核模式等）。

---

## 四、核心模块详细设计

### 4.1 认证与权限

**登录流程（JWT 本地）**
1. `GET /auth/captcha` → svg-captcha，缓存（内存 Map + TTL 5min，key=captchaId）。
2. `POST /auth/login`（username, password, captchaId, captcha）：
   - 校验验证码 → bcrypt 校验密码 → 失败计数（≥5 次锁定 15min，`failCount/lockedUntil`）→ 签发 access(2h)+refresh(7d) → 重置计数。
3. `POST /auth/refresh`；`POST /auth/logout`（refresh 入黑名单内存/TTL）。
4. `GET /auth/profile` 返回用户 + 角色 + 权限码 + 菜单 + 数据范围。

**SSO 预留**：`SsoAdapter` 接口 `{ getLoginUrl(), handleCallback(code) }`，`MockSsoAdapter` 抛 "未启用"；预留 OIDC/SAML 实现位。

**权限校验链**：
`JwtGuard`（认证）→ `PermGuard`（`@Perm('content:create')` 校验权限码）→ `DataScopeGuard`（注入数据范围到 request）。

**数据权限实现**：`DataScopeService.buildWhere(user, resource)` 返回 Prisma `where` 片段：
- ALL：`{}`
- SITE：`{ siteId: { in: user.siteIds } }`
- CATEGORY：`{ categoryId: { in: 栏目子树ids } }`
- SELF：`{ createdBy: user.id }`

### 4.2 内容创作

**动态字段校验**：`ContentModelModule.buildValidator(modelId)` 依据 `ContentModelField.rules` 动态构造校验函数（用 `zod` 动态 schema），保存时校验 `extFields`。

**保存与版本**：
- `create/update` 事务：写 Content → 计算 nextVersion → 写 ContentVersion → 裁剪保留 20 条。
- 草稿自动保存 `PUT /contents/:id/autosave`：仅更新 body/title 等，不写版本，记 `updatedAt`。

**状态机**：`ContentStateMachine.canTransit(from, to)` 白名单；非法迁移抛 400。

```
DRAFT → PENDING → AUDITING → APPROVED → PUBLISHED → OFFLINE → ARCHIVED
              ↘ REJECTED →（编辑）→ PENDING
APPROVED(SCHEDULED) →（到点）→ PUBLISHED
```

**批量操作**：`POST /contents/batch`，`$transaction` 逐条，返回 `{ success:[], failed:[{id,reason}] }`。

**导入导出**：
- Excel：`exceljs`；Word：`mammoth` 转 HTML 入 body。
- 导入模板按模型字段生成；逐行校验，错误行汇总报告返回。
- 导出流式响应 `Content-Disposition`。

**预览**：`GET /contents/:id/preview?device=pc|mobile` 返回渲染数据；前端 `PreviewFrame` iframe `srcdoc` 注入响应式模板（`device` 切换 width/UA 样式）。

### 4.3 版本管理

- 列表/详情/`diff`（`diff` 库对 JSON 快照逐字段对比）/回滚（快照写回 + 生成新版本）。

### 4.4 审核流程

**流程匹配**：提交审核时按 `category → model → DEFAULT` 顺序匹配 `AuditFlow`，创建首个 `AuditTask`，Content 置 `AUDITING` + `currentAuditNode`。

**会签/或签**：
- SIGN：`AuditTask.approvers` 全部通过 → 完成节点 → 建下一节点。
- OR：任一通过 → 完成节点。
- 驳回：任意审核人驳回 → Content `REJECTED`，任务 `CANCELLED`，通知编辑。

**超时提醒**：`@Cron('*/10 * * * *')` 扫描 `AuditTask.status=PENDING && timeoutAt < now` → 发通知（站内信+邮件），标记已提醒避免重复。

**敏感词**：`AcAutomaton` 单例（`OnModuleInit` 加载，增删改重建）；`POST /contents/check-sensitive` 返回 `[{word,index}]`；提交时 HIGH 级命中直接拦截。

**AI 图片审核**：`AiAuditAdapter` 接口，`MockAiAuditAdapter.audit(url)` 恒返回 `{ pass: true }`；内容保存时对图片 URL 异步调用，结果落 `MediaReference` 或日志（预留）。

### 4.5 发布管理

**渠道适配器**：
```ts
interface ChannelAdapter {
  code: string;
  publish(content: Content): Promise<PublishResult>;
  offline(content: Content): Promise<PublishResult>;
}
```
实现：`WebChannel`（写发布快照表/触发静态化，本期写 `PublishRecord` 成功）、`AppChannel`、`MiniChannel`、`H5Channel`、`ThirdPartyChannel`（HTTP 回调，配置 URL）。`ChannelRegistry` 注册，`ChannelConfig` 控制启停。

**流程**：
1. `POST /publishes`（contentId, channels[], mode, scheduledAt）。
2. 即时：事务外逐渠道调用，写 `PublishRecord`，全成功 → Content `PUBLISHED` + `publishedAt`；任一失败记录失败，可重试。
3. 定时：`scheduledAt` 落库，cron 每分钟扫描执行。
4. 重试：`@Cron('*/5 * * * *')` 扫描 `FAILED && retryCount<3`，指数退避（记录 nextRetryAt 可加字段）。
5. 下线：逐渠道 offline，写记录，Content `OFFLINE`。

**定时任务清单（SchedulerModule）**：
| Cron | 任务 |
|------|------|
| `* * * * *` | 到点定时发布、到点定时下线 |
| `*/5 * * * *` | 发布失败重试 |
| `*/10 * * * *` | 审核超时提醒 |
| `0 2 * * *` | 日志清理（180 天）、软删除物理清除（30 天）、版本兜底裁剪、DB 备份 |

### 4.6 站点与栏目

- 栏目树接口内存建树；迁移校验防环；删除有内容时 409。
- 排序规则在查询时应用（`weight desc` / `publishedAt desc`）。

### 4.7 推荐位

- CRUD + 手动编排（选内容、排序）+ 规则填充（按标签/栏目/热度查询取前 N）。
- 生效时间过滤；预览接口返回渲染数据。

### 4.8 媒体资源

- 上传：`multer` → `uploads/yyyy/MM/`；`sharp` 压缩/裁剪/水印/格式转换（可配）；`ffprobe`（可选）取视频元信息。
- 分片：`POST /media/chunk`（临时目录）+ `POST /media/merge`。
- 引用：内容保存解析 HTML `src`/附件 URL → 写 `MediaReference`；删除前查 refs，有引用拒绝（409）或提示强制。
- 存储适配器：`StorageAdapter`（Local 实现；OSS/COS/S3 预留）；统计接口汇总 `uploads` 用量。

### 4.9 标签与分类

- 标签合并（更新 ContentTag、删旧）、使用统计（groupBy）。
- 分类树同栏目。

### 4.10 评论

- 审核模式配置 `comment.auditMode`（PRE/POST）；先审后发时新评论 `PENDING`。
- 回复、删除、屏蔽、敏感词过滤、举报处理。

### 4.11 统计分析

- 生产/质量/效率统计：`groupBy` + 时间范围。
- 运营统计：埋点接口 `POST /stats/events`（open API），落 `ContentMetric` 按日聚合（upsert）。
- 看板：`GET /stats/dashboard` 聚合；前端 ECharts。
- 导出：`exceljs` / `pdfkit`。

### 4.12 系统配置

- `SystemConfig` KV，分组管理；敏感值 `encrypted=true` 用 AES（密钥 env）加解密。
- `ConfigService` 内存缓存 + 更新刷新（热更新）。

### 4.13 消息通知

- `NotifyChannel`：`InboxChannel`（落库）、`EmailChannel`（nodemailer，SMTP 配置）、`SmsChannel`（Mock，日志打印）。
- `NotifyService.send(userIds, template, vars, channels[])`；事件：审核任务/结果、发布结果、系统公告。
- 站内信列表/已读。

### 4.14 操作日志

- `@Log({action,target})` 装饰器 + `LogInterceptor` 记录（before 由 Service 通过 `logContext` 传入）。
- 查询/导出；异常告警（如 1 分钟内删除 >N 条 → 通知管理员）。

### 4.15 开放 API

- `OpenApiGuard`：`X-App-Key/X-Timestamp/X-Sign(HMAC-SHA256)` + 时间窗校验。
- 限流：`@nestjs/throttler`（内存，按 appKey）。
- 接口：内容查询、发布回调、同步、文件上传、SSO 对接；Swagger 文档。

### 4.16 健康检查

- `GET /health`：DB ping（`SELECT 1`）、磁盘空间、版本号；返回 200/503。

---

## 五、前端设计（Ant Design Vue + WangEditor）

### 5.1 路由与权限

- 静态路由（login/404）+ 动态路由（登录后按权限码过滤 `asyncRoutes` 注入）。
- `v-perm="'content:create'"` 按钮级控制。
- `permission` store 维护权限码集合与菜单树。

### 5.2 通用组件

| 组件 | 说明 |
|------|------|
| `ProTable` | 查询表单 + 分页 + 批量 + 列配置（基于 `a-table`） |
| `RichEditor` | WangEditor 封装：图片上传（对接 `/media/upload`）、裁剪（vue-cropper）、水印、视频嵌入、代码块 |
| `MarkdownEditor` | md-editor-v3 |
| `DynamicForm` | 按 `ContentModelField` 渲染 `a-input/a-select/a-date-picker/ImageUpload/RelationSelect`，规则转换 |
| `ImageUpload` | 上传+裁剪+预览，返回 URL |
| `TreeSelect` | 栏目/分类树选择 |
| `PreviewFrame` | iframe + PC/移动端切换（`srcdoc` 或预览路由） |
| `AuditTimeline` | 审核记录时间线 |

### 5.3 关键页面

- **内容编辑页**：`a-form` 基础区 + `DynamicForm` 扩展区 + 右侧属性面板（发布/SEO/标签/分类/关联/推荐）；底部草稿自动保存（30s）与版本入口；顶部预览、提交审核。
- **待审核页**：筛选 + 列表 + 详情抽屉（正文 + 敏感词高亮 + 审核历史 + 通过/驳回）。
- **数据看板**：ECharts 折线/柱状/饼图卡片。
- **移动端审批**：`MobileLayout` 简化列表/详情/操作，H5 适配。
- **预览页**：`/preview/:id?device=`，iframe 渲染响应式模板。

### 5.4 请求层

`utils/request.ts`：baseURL、token 注入、刷新 token、统一错误 `message.error`、401 跳登录、文件上传/下载封装。

---

## 六、接口设计（REST 摘要）

统一响应 `{ code, message, data }`；分页 `{ page,pageSize,total,list }`。

### 6.1 认证
`GET /auth/captcha` · `POST /auth/login` · `POST /auth/refresh` · `POST /auth/logout` · `GET /auth/profile` · `GET /auth/sso/login`（预留）

### 6.2 内容
`GET/POST /contents` · `GET/PUT/DELETE /contents/:id` · `POST /contents/:id/copy` · `POST /contents/batch` · `POST /contents/:id/submit` · `GET /contents/:id/preview` · `POST /contents/import` · `GET /contents/export` · `PUT /contents/:id/autosave` · `POST /contents/check-sensitive` · `GET /contents/:id/versions` · `GET /contents/:id/versions/diff` · `POST /contents/:id/versions/:v/rollback`

### 6.3 审核
`GET /audits/pending` · `POST /audits/:contentId/pass` · `POST /audits/:contentId/reject` · `GET /audits/:contentId/records` · `GET/POST/PUT/DELETE /audit-flows` · `GET/POST/PUT/DELETE /sensitive-words` · `POST /sensitive-words/import`

### 6.4 发布
`POST /publishes` · `POST /publishes/:contentId/offline` · `GET /publish-records` · `POST /publish-records/:id/retry` · `GET/PUT /channels`

### 6.5 站点/栏目/推荐位
`GET/POST/PUT/DELETE /sites` · `GET /categories/tree` · `POST/PUT/DELETE /categories` · `PUT /categories/:id/move` · `GET/POST/PUT/DELETE /recommend-slots` · `POST /recommend-slots/:id/items` · `GET /recommend-slots/:id/preview`

### 6.6 媒体/标签/分类/评论
`POST /media/upload` · `POST /media/chunk` · `POST /media/merge` · `GET /media` · `PUT/DELETE /media/:id` · `GET /media/:id/refs` · `GET /media/stats` · `GET/POST/PUT/DELETE /tags` · `POST /tags/merge` · `GET /tags/stats` · `GET/POST/PUT/DELETE /classifications` · `GET/PUT /comments` · `POST /comments/:id/reply` · `POST /comments/:id/report`

### 6.7 用户/角色/权限/日志
`GET/POST/PUT/DELETE /users` · `PUT /users/:id/roles` · `GET/POST/PUT/DELETE /roles` · `PUT /roles/:id/permissions` · `GET /permissions` · `GET /operation-logs` · `GET /operation-logs/export`

### 6.8 统计/配置/通知/健康
`GET /stats/production|quality|operation|efficiency|resources` · `GET /stats/dashboard` · `GET /stats/export` · `POST /stats/events`（open） · `GET/PUT /configs` · `GET /notify/messages` · `PUT /notify/messages/:id/read` · `GET /health`

### 6.9 开放 API
`GET /open/contents` · `POST /open/publish-callback` · `POST /open/sync` · `POST /open/upload`

---

## 七、非功能设计落地

### 7.1 性能
- 列表分页 + 索引（见 schema `@@index`）；复杂统计走聚合查询并加时间范围。
- SQLite WAL 提升读并发；写操作事务短小。
- 静态资源 Nginx 缓存；接口 gzip。
- 上传图片 `sharp` 压缩；缩略图按需生成。
- 目标：常规接口 ≤2s，批量发布 ≤30s（100 条，cron 分批处理）。

### 7.2 安全
- 全站 HTTPS（Nginx）；Helmet、CORS 白名单。
- 密码 bcrypt；失败锁定；验证码。
- JWT 短时效 + refresh；登出黑名单。
- XSS：后端 `sanitize-html` 清洗富文本；前端 WangEditor 输出再清洗。
- SQL 注入：Prisma 参数化。
- CSRF：JWT 头认证，无需 cookie（若用 cookie 加 SameSite+CSRF token）。
- 上传：类型/MIME/大小校验，`uploads` 目录禁止执行；文件名重命名。
- 敏感配置 AES 加密；日志脱敏。
- 等保二级：审计日志 ≥180 天、访问控制、备份。

### 7.3 兼容性
- 浏览器：Chrome/Edge/Firefox/Safari 最新两大版本。
- 分辨率 ≥1366×768；Ant Design Vue 响应式栅格。
- 移动端审批 H5（MobileLayout）。

### 7.4 可扩展
- 内容模型动态字段；审核流程 JSON 配置；渠道适配器插件；存储/AI/SSO/通知适配器接口；Open API；模块化预留微服务拆分。

### 7.5 可维护
- 分级日志（pino）；`/health`；配置热更新；DB 备份 cron（RPO≤1h）+ 恢复脚本（RTO≤4h）。

---

## 八、测试设计

| 层次 | 框架 | 范围 |
|------|------|------|
| 后端单测 | Jest | Service/工具（AC 自动机、状态机、数据权限 where 构建） |
| 后端 e2e | Jest + supertest | 认证、内容 CRUD、审核流转、发布、权限 |
| 前端单测 | Vitest | 工具函数、store、DynamicForm 渲染 |
| 前端组件 | Vitest + @vue/test-utils | 关键组件 |
| 接口契约 | Swagger + 手工/Postman | Open API |
| 性能 | k6（可选） | 列表/发布压测 |
| 安全 | OWASP ZAP（可选） | 扫描 |

覆盖率目标：核心 Service ≥70%。

---

## 九、部署与运维（单机）

### 9.1 部署步骤
1. 构建前端 `npm run build` → `web/dist`。
2. 构建后端 `npm run build` → `server/dist`；`prisma migrate deploy` + `prisma db seed`。
3. Nginx：静态指向 `web/dist`，`/api` 反代 `127.0.0.1:3000`，`/uploads` 反代或直出。
4. PM2：`pm2 start dist/main.js --name cms-api`。
5. SQLite 文件与 `uploads/` 放持久卷；cron 备份。

### 9.2 Docker Compose（可选）
```yaml
services:
  api:
    build: ./server
    volumes: ["./data:/app/data", "./uploads:/app/uploads"]
    environment: [DATABASE_URL=file:/app/data/cms.db]
  web:
    image: nginx
    volumes: ["./web/dist:/usr/share/nginx/html", "./nginx.conf:/etc/nginx/conf.d/default.conf"]
```

### 9.3 监控与备份
- 日志：pino → 文件 + 轮转；`/health` 供探活。
- 备份：`sqlite3 cms.db ".backup backup/cms-$(date).db"` 每小时；保留 7 天；上传目录每日增量。
- 恢复演练脚本。

---

