# nextjs-content内容管理系统（CMS）详细设计文档

> 版本：v1.0　|　技术栈：Next.js 14+ (App Router) + Prisma + Tailwind CSS + SQLite　|　部署：单机
> 本文档作为后续编码的基准，涵盖架构、数据模型、接口、模块设计、关键实现、测试与交付。

---

## 0. 技术选型定稿

| 类别 | 选型 | 说明 |
|------|------|------|
| 框架 | Next.js 14+ App Router（Node.js Runtime） | 全栈单体，Server Components + Server Actions + Route Handlers |
| 语言 | TypeScript（strict） | 全项目强类型 |
| ORM | Prisma | schema 驱动，迁移管理 |
| 数据库 | SQLite（WAL 模式） | 单机本地文件 `prisma/dev.db` |
| 样式 | Tailwind CSS + shadcn/ui | 无样式锁定，可定制 |
| 认证 | Auth.js (NextAuth v5) Credentials + JWT | 自建账号，**不对接外部 SSO** |
| 密码 | bcryptjs | 哈希存储 |
| 富文本 | TipTap（ProseMirror） | 支持 HTML/Markdown、图片/视频嵌入 |
| 表单校验 | React Hook Form + Zod | 前后端共用 schema |
| 客户端状态 | Zustand（仅少量 UI 状态） | 以服务端数据为主 |
| 文件存储 | 本地 `public/uploads`（Storage Adapter 抽象） | 单机落盘，未来可切 OSS |
| 图片处理 | sharp | 压缩、缩略图、水印 |
| 定时任务 | 独立 worker 进程（node-cron）+ DB 任务表 | **不放在 web 进程**，单机单实例 |
| 日志 | pino（应用日志）+ OperationLog 表（审计日志） | 分级 + 审计 |
| 图表 | Recharts | 数据看板 |
| API 文档 | OpenAPI JSON + Swagger UI（`/api-docs`） | 开放 API 文档 |
| 测试 | Vitest（单元）+ Playwright（E2E） | |
| 进程管理 | PM2（web + worker 两个进程） | 单机部署 |

**明确排除**：外部 SSO、AI 图片审核（改用敏感词 + 人工审核）、多实例分布式部署。

---

## 1. 系统架构设计

### 1.1 总体架构

单机部署，**两个 Node 进程**：`web`（Next.js）与 `worker`（定时任务/异步任务），共享同一个 SQLite 文件与上传目录。

```
                         ┌──────────────────────────────┐
                         │        浏览器 / 移动H5          │
                         └───────────────┬──────────────┘
                                         │ HTTPS
┌────────────────────────────────────────▼─────────────────────────────────┐
│                          Next.js web 进程 (PM2)                           │
│  ┌────────────┐ ┌───────────────┐ ┌──────────────┐ ┌──────────────────┐  │
│  │ App Router │ │ Server Actions│ │ Route Handler│ │ middleware(鉴权)  │  │
│  └─────┬──────┘ └──────┬────────┘ └──────┬───────┘ └──────────────────┘  │
│        └───────────────┴─────────────────┘                               │
│                        │                                                 │
│  ┌─────────────────────▼─────────────────────────────────────────────┐   │
│  │                     Service 层（业务逻辑）                          │   │
│  │ content / audit / publish / media / user / stats / notify ...      │   │
│  └─────────────────────┬─────────────────────────────────────────────┘   │
│  ┌─────────────────────▼─────────────────────────────────────────────┐   │
│  │              Prisma Client（数据访问）                              │   │
│  └───────────────────────────────────────────────────────────────────┘   │
└────────────────────────────────────────┬─────────────────────────────────┘
                                         │
        ┌────────────────────────────────▼──────────────────────────────┐
        │  SQLite (WAL)  prisma/dev.db    +    public/uploads/           │
        └────────────────────────────────▲──────────────────────────────┘
                                         │
┌────────────────────────────────────────┴─────────────────────────────────┐
│                       worker 进程 (PM2, 单实例)                            │
│   node-cron 每分钟：定时发布 / 定时下线 / 审核超时提醒 / 任务重试           │
└──────────────────────────────────────────────────────────────────────────┘
```

**设计理由**：cron 与 web 分离，避免 Next.js 多路由触发重复任务，且 worker 单实例天然无并发锁问题；SQLite 单写者特性下，写操作集中在 Service 层用事务保证一致性。

### 1.2 目录结构

```
cms/
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── seed.ts                    # 初始化管理员/角色/权限/示例数据
├── scripts/
│   └── worker.ts                  # cron + 任务消费入口（tsx 运行）
├── src/
│   ├── app/
│   │   ├── (auth)/login/page.tsx
│   │   ├── (admin)/
│   │   │   ├── layout.tsx         # 侧边栏/顶栏/权限守卫
│   │   │   ├── dashboard/page.tsx
│   │   │   ├── content/
│   │   │   │   ├── page.tsx               # 列表
│   │   │   │   ├── new/page.tsx
│   │   │   │   ├── [id]/edit/page.tsx
│   │   │   │   └── [id]/versions/page.tsx
│   │   │   ├── audit/page.tsx
│   │   │   ├── category/page.tsx
│   │   │   ├── media/page.tsx
│   │   │   ├── recommend/page.tsx
│   │   │   ├── comment/page.tsx
│   │   │   ├── stats/page.tsx
│   │   │   └── system/{users,roles,models,sensitive-words,workflow,config,logs}/page.tsx
│   │   ├── api/
│   │   │   ├── auth/[...nextauth]/route.ts
│   │   │   ├── upload/route.ts
│   │   │   ├── notifications/unread-count/route.ts
│   │   │   └── v1/                        # 开放 API
│   │   │       ├── contents/route.ts
│   │   │       ├── contents/[id]/route.ts
│   │   │       ├── categories/route.ts
│   │   │       ├── recommend/[code]/route.ts
│   │   │       └── metrics/report/route.ts
│   │   ├── api-docs/page.tsx
│   │   ├── layout.tsx
│   │   └── globals.css
│   ├── components/
│   │   ├── ui/                    # shadcn 基础组件
│   │   ├── editor/                # TipTap 封装 + 图片上传
│   │   ├── content/               # 业务组件（列表/表单/动态字段）
│   │   └── layout/                # Sidebar/Breadcrumb/PermissionGate
│   ├── lib/
│   │   ├── db.ts                  # Prisma 单例
│   │   ├── auth.ts                # Auth.js 配置
│   │   ├── rbac.ts                # 权限校验 + 数据范围
│   │   ├── storage.ts             # StorageAdapter（Local）
│   │   ├── sensitive.ts           # 敏感词（Aho-Corasick）
│   │   ├── logger.ts              # pino
│   │   ├── config.ts              # SystemConfig 加载
│   │   ├── errors.ts              # AppError 体系
│   │   ├── sign.ts                # 开放 API HMAC 签名
│   │   └── validators/            # Zod schemas（content/user/...）
│   ├── server/
│   │   ├── actions/               # Server Actions（薄层）
│   │   │   ├── content.ts audit.ts publish.ts media.ts user.ts category.ts
│   │   │   ├── recommend.ts comment.ts system.ts notify.ts
│   │   └── services/              # 核心业务逻辑（可复用）
│   │       ├── content.service.ts audit.service.ts publish.service.ts
│   │       ├── media.service.ts user.service.ts stats.service.ts
│   │       ├── category.service.ts recommend.service.ts comment.service.ts
│   │       └── notify.service.ts log.service.ts
│   ├── types/
│   └── middleware.ts
├── public/uploads/                # 本地文件（.gitignore）
├── tests/{unit,e2e}/
├── .env
├── next.config.js
├── tailwind.config.ts
├── package.json
└── ecosystem.config.js            # PM2 配置（web + worker）
```

### 1.3 分层职责

| 层 | 职责 | 约束 |
|----|------|------|
| Route Handler / Server Action | 参数解析、鉴权、调用 Service、返回 | 不写业务逻辑 |
| Service | 状态流转、事务、日志、通知 | 唯一可访问 Prisma 的层；纯函数化输入输出 |
| Prisma | 数据访问 | 仅在 Service 内使用 |

**约定**：`db.ts` 导出单例 `prisma`，禁止在组件中直接 import 使用。

---

## 2. 数据模型设计（Prisma Schema）

### 2.1 SQLite 适配约定

- **无原生枚举**：枚举字段用 `String` + Zod 校验（值集合在 `lib/validators/enums.ts` 统一定义）。
- **无数组类型**：多值用关联表或 JSON 字符串（`String` 存 JSON，Zod 校验结构）。
- **JSON 字段**：统一封装 `parseJson<T>(s, schema)`，避免裸 `JSON.parse`。
- **WAL 模式**：启动时执行 `PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;`。
- **软删除**：所有可删主表带 `deletedAt DateTime?`，查询默认过滤。
- **时间**：Prisma `DateTime` 存 ISO，SQLite 内部存储 UTC。

### 2.2 完整 Schema

```prisma
generator client { provider = "prisma-client-js" }
datasource db {
  provider = "sqlite"
  url      = env("DATABASE_URL")   // file:./dev.db
}

// ======================= 用户与权限 =======================
model User {
  id           String   @id @default(cuid())
  username     String   @unique
  passwordHash String
  realName     String?
  email        String?
  phone        String?
  status       String   @default("ACTIVE")   // ACTIVE|DISABLED
  departmentId String?
  department   Department? @relation(fields: [departmentId], references: [id])
  roles        UserRole[]
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt
  deletedAt    DateTime?
}

model Department {
  id       String  @id @default(cuid())
  name     String
  parentId String?
  parent   Department?  @relation("DeptTree", fields: [parentId], references: [id])
  children Department[] @relation("DeptTree")
  users    User[]
}

model Role {
  id          String @id @default(cuid())
  name        String @unique
  code        String @unique      // ADMIN|EDITOR|AUDITOR|OPERATOR
  description String?
  users       UserRole[]
  permissions RolePermission[]
}

model UserRole {
  userId String
  roleId String
  user   User @relation(fields: [userId], references: [id], onDelete: Cascade)
  role   Role @relation(fields: [roleId], references: [id], onDelete: Cascade)
  @@id([userId, roleId])
}

model Permission {
  id    String @id @default(cuid())
  code  String @unique            // content:article:create
  name  String
  type  String                    // MENU|BUTTON|API
  roles RolePermission[]
}

model RolePermission {
  roleId       String
  permissionId String
  role         Role       @relation(fields: [roleId], references: [id], onDelete: Cascade)
  permission   Permission @relation(fields: [permissionId], references: [id], onDelete: Cascade)
  @@id([roleId, permissionId])
}

// 用户可访问的站点/栏目（数据权限）
model DataScope {
  id         String  @id @default(cuid())
  userId     String
  scopeType  String              // SITE|CATEGORY
  scopeId    String
  @@unique([userId, scopeType, scopeId])
}

// ======================= 站点与栏目 =======================
model Site {
  id         String   @id @default(cuid())
  name       String
  domain     String?
  config     String?              // JSON
  status     String   @default("ACTIVE")
  categories Category[]
  contents   Content[]
  createdAt  DateTime @default(now())
  deletedAt  DateTime?
}

model Category {
  id        String  @id @default(cuid())
  siteId    String
  site      Site    @relation(fields: [siteId], references: [id])
  parentId  String?
  parent    Category?  @relation("CatTree", fields: [parentId], references: [id])
  children  Category[] @relation("CatTree")
  name      String
  slug      String
  modelId   String?
  model     ContentModel? @relation(fields: [modelId], references: [id])
  sort      Int     @default(0)
  seoTitle  String?
  seoKeywords    String?
  seoDescription String?
  status    String  @default("ACTIVE")
  contents  Content[]
  deletedAt DateTime?
  @@unique([siteId, slug])
}

// ======================= 内容模型 =======================
model ContentModel {
  id         String @id @default(cuid())
  name       String @unique     // article|video|gallery
  label      String
  fields     String             // JSON: FieldDef[]
  categories Category[]
  contents   Content[]
  deletedAt  DateTime?
}

// ======================= 内容主体 =======================
model Content {
  id          String  @id @default(cuid())
  siteId      String
  site        Site    @relation(fields: [siteId], references: [id])
  categoryId  String
  category    Category @relation(fields: [categoryId], references: [id])
  modelId     String
  model       ContentModel @relation(fields: [modelId], references: [id])

  title          String
  subtitle       String?
  summary        String?
  coverUrl       String?
  body           String
  bodyFormat     String  @default("HTML")   // HTML|MARKDOWN
  extraFields    String?                    // JSON 自定义字段值

  author         String?
  source         String?
  isOriginal     Boolean @default(true)
  keywords       String?
  seoTitle       String?
  seoKeywords    String?
  seoDescription String?
  urlAlias       String?

  status      String  @default("DRAFT")  // DRAFT|PENDING|APPROVED|REJECTED|PUBLISHED|OFFLINE|ARCHIVED
  weight      Int     @default(0)
  isTop       Boolean @default(false)
  isRecommend Boolean @default(false)

  publishAt   DateTime?
  offlineAt   DateTime?
  publishedAt DateTime?
  auditAt     DateTime?
  auditBy     String?

  currentVersion Int @default(1)
  versions    ContentVersion[]
  tags        ContentTag[]
  publishes   PublishRecord[]
  audits      AuditRecord[]
  comments    Comment[]

  createdBy   String
  updatedBy   String?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
  deletedAt   DateTime?

  @@index([status, categoryId, publishAt])
  @@index([siteId, status, deletedAt])
  @@index([categoryId, status])
}

model ContentVersion {
  id        String  @id @default(cuid())
  contentId String
  content   Content @relation(fields: [contentId], references: [id], onDelete: Cascade)
  version   Int
  snapshot  String
  createdBy String
  createdAt DateTime @default(now())
  @@unique([contentId, version])
  @@index([contentId])
}

// ======================= 标签 =======================
model Tag {
  id       String @id @default(cuid())
  name     String @unique
  contents ContentTag[]
}
model ContentTag {
  contentId String
  tagId     String
  content   Content @relation(fields: [contentId], references: [id], onDelete: Cascade)
  tag       Tag     @relation(fields: [tagId], references: [id], onDelete: Cascade)
  @@id([contentId, tagId])
  @@index([tagId])
}

// ======================= 审核 =======================
model Workflow {
  id         String  @id @default(cuid())
  name       String
  categoryId String?              // null=默认流程
  steps      String               // JSON: [{step, roleCodes:[], mode:'ANY'|'ALL'}]
  timeoutHours Int?               // 审核超时提醒
  enabled    Boolean @default(true)
  deletedAt  DateTime?
}

model AuditRecord {
  id        String   @id @default(cuid())
  contentId String
  content   Content  @relation(fields: [contentId], references: [id], onDelete: Cascade)
  step      Int      @default(1)
  auditorId String
  result    String    // PASS|REJECT
  comment   String?
  createdAt DateTime @default(now())
  @@index([contentId, step])
}

// ======================= 发布 =======================
model PublishRecord {
  id        String   @id @default(cuid())
  contentId String
  content   Content  @relation(fields: [contentId], references: [id], onDelete: Cascade)
  channel   String    // WEB|APP|MINI|H5
  action    String    // PUBLISH|OFFLINE
  status    String    // PENDING|SUCCESS|FAILED
  message   String?
  operator  String?
  createdAt DateTime @default(now())
  @@index([contentId, channel])
  @@index([status])
}

// ======================= 媒体 =======================
model Media {
  id           String   @id @default(cuid())
  filename     String
  originalName String
  mimeType     String
  size         Int
  url          String
  thumbnailUrl String?
  folder       String   @default("/")
  tags         String?
  width        Int?
  height       Int?
  duration     Int?
  uploadedBy   String
  createdAt    DateTime @default(now())
  deletedAt    DateTime?
  @@index([folder, deletedAt])
}

model MediaReference {
  id      String @id @default(cuid())
  mediaId String
  refType String   // CONTENT
  refId   String
  @@index([mediaId])
  @@index([refType, refId])
}

// ======================= 推荐位 =======================
model RecommendSlot {
  id     String @id @default(cuid())
  code   String @unique
  name   String
  siteId String
  config String?           // JSON
  items  RecommendItem[]
}
model RecommendItem {
  id        String @id @default(cuid())
  slotId    String
  slot      RecommendSlot @relation(fields: [slotId], references: [id], onDelete: Cascade)
  contentId String
  sort      Int      @default(0)
  startAt   DateTime?
  endAt     DateTime?
  @@index([slotId, sort])
}

// ======================= 评论 =======================
model Comment {
  id        String   @id @default(cuid())
  contentId String
  content   Content  @relation(fields: [contentId], references: [id], onDelete: Cascade)
  nickname  String
  email     String?
  body      String
  status    String   @default("PENDING")  // PENDING|APPROVED|REJECTED
  parentId  String?
  createdAt DateTime @default(now())
  @@index([contentId, status])
}

// ======================= 敏感词 / 通知 / 日志 / 配置 =======================
model SensitiveWord {
  id       String  @id @default(cuid())
  word     String  @unique
  category String?
  enabled  Boolean @default(true)
}

model Notification {
  id        String   @id @default(cuid())
  userId    String
  title     String
  body      String
  type      String   // AUDIT|PUBLISH|SYSTEM
  read      Boolean  @default(false)
  link      String?
  createdAt DateTime @default(now())
  @@index([userId, read])
}

model OperationLog {
  id         String   @id @default(cuid())
  userId     String?
  username   String?
  action     String
  targetType String
  targetId   String?
  detail     String?   // JSON {before, after}
  ip         String?
  userAgent  String?
  createdAt  DateTime @default(now())
  @@index([targetType, targetId])
  @@index([createdAt])
}

model SystemConfig {
  key       String @id
  value     String
  updatedAt DateTime @updatedAt
}

// 开放 API 密钥
model ApiKey {
  id         String   @id @default(cuid())
  name       String
  appKey     String   @unique
  secretHash String
  scopes     String   // JSON: ["content:read"]
  rateLimit  Int      @default(60)  // 次/分钟
  enabled    Boolean  @default(true)
  createdAt  DateTime @default(now())
}

// 指标上报（PV/UV/点赞/分享）
model ContentMetric {
  id        String   @id @default(cuid())
  contentId String
  date      String   // yyyy-MM-dd
  pv        Int      @default(0)
  uv        Int      @default(0)
  likes     Int      @default(0)
  shares    Int      @default(0)
  @@unique([contentId, date])
}

// 异步任务（cron 产出，worker 消费，失败重试）
model Task {
  id         String   @id @default(cuid())
  type       String   // PUBLISH|OFFLINE|REMIND
  payload    String   // JSON
  status     String   @default("PENDING")  // PENDING|RUNNING|DONE|FAILED
  retryCount Int      @default(0)
  lastError  String?
  runAt      DateTime @default(now())
  createdAt  DateTime @default(now())
  @@index([status, runAt])
}
```

### 2.3 内容状态机

```
                ┌──────────── 驳回(REJECT) ────────────┐
                ▼                                       │
DRAFT ─提交─▶ PENDING ─审核通过─▶ APPROVED ─发布─▶ PUBLISHED ─下线─▶ OFFLINE
  ▲              │                                    │                  │
  │              └─(草稿编辑)─┐                        └─归档─▶ ARCHIVED ◀─┘
  └──────────────────────────┘                                       (重新发布可回 APPROVED)
```

- 状态流转**只允许**在 `content.service.ts` 的状态机函数中发生，函数内校验前置状态。
- 每次流转写 `OperationLog`；审核写 `AuditRecord`；发布写 `PublishRecord`。

### 2.4 字段级约定

- `Content.body`：HTML 或 Markdown 字符串；图片节点带 `data-media-id` 用于引用追踪。
- `Content.extraFields`：`Record<string, unknown>`，按模型 `fields` 定义 Zod 校验。
- `ContentModel.fields`：`FieldDef[]`：

```ts
type FieldDef = {
  key: string; label: string;
  type: 'text'|'textarea'|'richtext'|'number'|'date'|'select'|'image'|'video'|'file'|'relation';
  required: boolean; defaultValue?: unknown;
  options?: { label: string; value: string }[];   // select
  relation?: { model: 'Content'; multiple: boolean };
  rules?: { min?: number; max?: number; pattern?: string };
}
```

---

## 3. 认证与权限设计

### 3.1 认证（Auth.js v5，自建账号）

- Credentials Provider：`username + password`，`bcryptjs` 校验。
- 会话 JWT，`httpOnly` Cookie，有效期 8h，滑动续期。
- `middleware.ts` 匹配 `/(admin)` 与 `/api/(?!v1|auth|upload).*`，未登录跳 `/login`。
- 登录限流：内存令牌桶，5 次/分钟/IP；连续失败 5 次锁定 15 分钟（内存记录，单机可行）。
- 首次部署由 `seed.ts` 创建 `admin` 用户（密码从 env 读取并强制首次登录修改）。

```ts
// src/lib/auth.ts
export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: 'jwt', maxAge: 8 * 3600 },
  pages: { signIn: '/login' },
  providers: [Credentials({
    async authorize(c) {
      const u = await prisma.user.findUnique({ where: { username: c.username } })
      if (!u || u.deletedAt || u.status !== 'ACTIVE') return null
      if (!(await bcrypt.compare(c.password, u.passwordHash))) return null
      return { id: u.id, name: u.username, mustChangePwd: u.mustChangePwd }
    }
  })],
  callbacks: {
    jwt({ token, user }) { if (user) token.uid = user.id; return token },
    session({ session, token }) { session.user.id = token.uid as string; return session }
  }
})
```

### 3.2 授权（RBAC + 数据权限）

- 权限码：`{模块}:{对象}:{操作}`，如 `content:article:create`、`content:article:audit`、`system:user:manage`、`media:manage`、`stats:view`。
- **三层校验**：
  1. `middleware`：登录态。
  2. 页面/布局：Server Component 中 `await requirePermission(code)`，无权限渲染 403 页。
  3. 操作：每个 Server Action 首行 `await requirePermission(code)`（**不依赖前端隐藏按钮**）。
- **数据权限**：`buildDataScope(user)` 返回 `{ siteIds: string[], categoryIds: string[] | null }`（null 表示全部）；内容查询统一追加 where 条件。
- 权限集合缓存：`unstable_cache` 5 分钟，key 含 userId；角色/权限变更时 `revalidateTag('perm:'+userId)`。

```ts
// src/lib/rbac.ts
export async function requirePermission(code: string) {
  const s = await auth()
  if (!s?.user) redirect('/login')
  const perms = await getPermissionSet(s.user.id)   // Set<string>，缓存
  if (!perms.has(code) && !perms.has('*')) throw new ForbiddenError(code)
  return s.user
}
export async function buildDataScope(userId: string) {
  const scopes = await prisma.dataScope.findMany({ where: { userId } })
  const siteIds = scopes.filter(s => s.scopeType === 'SITE').map(s => s.scopeId)
  const catIds  = scopes.filter(s => s.scopeType === 'CATEGORY').map(s => s.scopeId)
  const isAdmin = (await getPermissionSet(userId)).has('*')
  return { isAdmin, siteIds, categoryIds: catIds.length ? catIds : null }
}
```

### 3.3 默认角色与权限

| 角色 | 核心权限 |
|------|----------|
| ADMIN | `*`（全部） |
| EDITOR | content 增改查、提交审核、media 管理、草稿；不可审核发布 |
| AUDITOR | content 查看、审核（通过/驳回）、审核历史 |
| OPERATOR | 栏目/推荐位/评论管理、发布/下线、stats 查看 |

`seed.ts` 中写入权限字典与角色映射。

---

## 4. 模块详细设计

### 4.1 内容创作模块

**页面**：`/content` 列表（服务端分页、状态/栏目/关键词筛选）、`/content/new`、`/content/[id]/edit`、`/content/[id]/versions`。

**编辑器**（`components/editor/`）：
- TipTap：StarterKit + Image + Link + Table + CodeBlock + Placeholder + TextAlign。
- 图片上传：自定义扩展，调用 `/api/upload`，返回 `{url, mediaId}`，插入 `<img data-media-id src>`。
- Markdown 模式：TipTap markdown 扩展，`bodyFormat` 记录。
- 视频：`<video>` 节点，插入 `data-media-id`。

**草稿自动保存**：
- Client 端 `useDebounce(30s)` + `beforeunload` 提示；调用 `saveDraft` Action。
- 仅 `DRAFT`/`REJECTED` 状态可覆盖保存；保存不产生版本、不改变 `currentVersion`。

**版本管理**：
- 生成时机：① 提交审核时；② 发布成功时；③ 手动"保存版本"。
- 保留最近 20 个，超出删除最旧（在事务内）。
- 版本对比：前端 diff（`diff` 库）展示标题/正文差异；回滚 = 将快照写回当前内容并生成新版本。

**动态字段渲染**：
- 读取 `ContentModel.fields`，按类型映射控件（`DynamicField` 组件）。
- Zod 动态生成：`buildModelSchema(fields)` 返回 `ZodObject`，与通用 schema `merge`。

**校验 schema**（前后端共用）：

```ts
// lib/validators/content.ts
export const contentBaseSchema = z.object({
  title: z.string().min(1).max(200),
  subtitle: z.string().max(200).optional(),
  summary: z.string().max(500).optional(),
  coverUrl: z.string().url().optional().or(z.literal('')),
  body: z.string().min(1),
  bodyFormat: z.enum(['HTML','MARKDOWN']).default('HTML'),
  categoryId: z.string().cuid(),
  tags: z.array(z.string()).max(20).default([]),
  publishAt: z.coerce.date().optional(),
  offlineAt: z.coerce.date().optional(),
  seoTitle: z.string().max(200).optional(),
  // ...
})
export function buildContentSchema(fields: FieldDef[]) {
  return contentBaseSchema.extend({ extraFields: buildModelSchema(fields) })
}
```

**Server Action 列表**：`createContent`、`updateContent`、`saveDraft`、`deleteContent`、`batchDelete`、`batchMove`、`copyContent`、`submitForAudit`、`importContents`、`exportContents`。

### 4.2 审核模块

**工作台** `/audit`：查询 `PENDING` 且当前用户角色命中当前步骤 `roleCodes` 的内容（按栏目匹配 `Workflow`，无匹配用默认流程）。

**流程引擎**（`audit.service.ts`）：

```ts
async function resolveWorkflow(tx, categoryId) {
  return (await tx.workflow.findFirst({ where: { categoryId, enabled: true, deletedAt: null } }))
      ?? (await tx.workflow.findFirst({ where: { categoryId: null, enabled: true, deletedAt: null } }))
}

async function currentStep(tx, contentId, wf) {
  const records = await tx.auditRecord.findMany({ where: { contentId }, orderBy: { step: 'asc' } })
  const steps = JSON.parse(wf.steps) as Step[]
  for (const s of steps) {
    const rs = records.filter(r => r.step === s.step && r.result === 'PASS')
    const passed = s.mode === 'ALL'
      ? s.roleCodes.every(rc => rs.some(r => hasRole(r.auditorId, rc)))  // 需按人展开
      : rs.length > 0
    if (!passed) return { step: s, isLast: s.step === steps.length }
  }
  return { step: null, isLast: true }
}
```

> 会签（ALL）实现：需将 `roleCodes` 展开为具体审核人集合，记录中每人一条 PASS 才算通过。简化版：`ALL` 仅支持单角色展开成员。

**提交审核 `submitForAudit`**（事务）：
1. 校验状态 `DRAFT|REJECTED`。
2. 敏感词检测（标题+正文），返回命中列表（**命中不阻断，标记展示**）。
3. 生成版本快照（version+1）。
4. 更新状态 `PENDING`、`publishAt` 保留。
5. 写 `OperationLog`。
6. 通知对应步骤审核人（站内信）。

**审核 `audit`**（事务）：
1. 校验 `PENDING` 且当前用户属于当前步骤角色。
2. 写 `AuditRecord`。
3. `REJECT` → 状态 `REJECTED`，通知作者。
4. `PASS` 且步骤通过：
   - 非末步 → 通知下一步审核人；
   - 末步 → 状态 `APPROVED`，`auditAt/auditBy`；若配置"自动发布"→ 调用发布；否则保持 APPROVED 等待发布。

**审核超时提醒**：worker 每分钟查 `PENDING` 且 `updatedAt + timeoutHours < now` 的内容，给当前步骤审核人发通知（同一内容每天最多一次，用 `Task` 去重或内存 set）。

### 4.3 发布模块

**渠道适配器**：

```ts
// publish.service.ts
interface ChannelAdapter {
  channel: Channel
  publish(c: Content): Promise<{ ok: boolean; message?: string }>
  offline(c: Content): Promise<{ ok: boolean; message?: string }>
}
```

- 单机/SQLite 阶段：各渠道实现为**写 `PublishRecord` + 触发回调（可选）+ 标记成功**；真实内容分发由站点/App 通过开放 API（4.8）拉取 `PUBLISHED` 内容。
- 发布主流程：遍历目标渠道（内容级配置或全局默认 `['WEB','APP']`）→ 逐渠道调用 → 写记录 → 全部成功则 `PUBLISHED + publishedAt`；部分失败则保持 APPROVED 并在列表标红，提供"重试失败渠道"。

**定时发布/下线**（worker）：
- cron `* * * * *`：
  - `APPROVED && publishAt<=now` → 生成 `PUBLISH` Task（幂等：同内容同分钟去重）。
  - `PUBLISHED && offlineAt<=now` → 生成 `OFFLINE` Task。
  - 消费 `Task` 表（`status=PENDING && runAt<=now`），失败重试最多 3 次，指数退避写 `lastError`。
- **幂等**：Task 以 `(type, contentId, 计划时间戳)` 唯一约束（可在 Task 加 `dedupeKey` 唯一索引）。

**下线**：`offline(contentId)` → 各渠道 offline → `OFFLINE`，记录日志；重新发布从 APPROVED 走。

### 4.4 媒体资源模块

- 上传 `POST /api/upload`（multipart）：MIME 白名单（图片/视频/文档）+ 扩展名校验 + 大小上限（图片 10MB / 视频 200MB / 文档 50MB，来自 `SystemConfig`）。
- `sharp` 处理图片：压缩、生成 200px 缩略图、可选水印；视频不转码，记录时长（如可读）。
- 落盘：`public/uploads/{yyyy}/{MM}/{cuid}.{ext}`，写 `Media` 表。
- **引用追踪**：保存内容时正则 `data-media-id="([^"]+)"` 提取，重建该内容的 `MediaReference`。
- 删除媒体：查 `MediaReference`，存在引用则**禁止删除**并提示引用内容列表。
- **StorageAdapter**：`lib/storage.ts` 定义接口 + `LocalStorageAdapter`；未来切 OSS 只加 adapter + 配置切换。
- 媒体库页面：网格视图、文件夹/标签筛选、批量删除、引用查看。

### 4.5 栏目与模型

- 栏目树：自关联；拖拽排序（`dnd-kit`）；移动校验目标非自身子孙；删除前校验无子栏目、无内容（或迁移提示）。
- 栏目属性：名称/slug/模型/排序/SEO/状态；`slug` 站点内唯一。
- 内容模型：`fields` JSON 编辑（可视化字段编辑页）；字段增删改的**兼容性检查**：
  - 新增：设默认值。
  - 删除：提示"已有 N 条内容使用该字段，将清理 extraFields 对应键"，二次确认后执行清理。
  - 改类型：提示风险，阻止有数据时改类型。

### 4.6 推荐位

`RecommendSlot`（code 唯一）+ `RecommendItem`。运营页：选 slot → 添加内容（搜索选择）→ 拖拽排序 → 设置生效时间。开放 API 按 `sort` 返回并过滤生效时间与内容状态。

### 4.7 数据统计

- 生产统计：内容量按状态/栏目/编辑人 `groupBy`。
- 质量统计：通过率/驳回率（`AuditRecord` 聚合）、敏感词命中（`OperationLog.detail` 提取）。
- 效率统计：平均审核时长（`auditAt - submitAt`，submitAt 需在提交时记录到版本或 AuditRecord，或新增字段 `submitAt`）。
- 运营统计：`ContentMetric` 聚合（PV/UV/点赞/分享）+ 本地评论量。
- 趋势：原生 SQL `strftime`。
- 看板：`/stats` 服务端取数 → Recharts 客户端渲染；支持导出 Excel（`exceljs`）。

> 为支持效率统计，`Content` 增加 `submitAt DateTime?`（提交审核时写入）。

### 4.8 开放 API（供站点/App）

- 路径 `/api/v1/*`，鉴权：`X-App-Key` + `X-Timestamp` + `X-Sign`。
- 签名：`HMAC-SHA256(secret, method + path + timestamp + body)`，`secret` 存 `ApiKey.secretHash`（存的是 secret 本身或加密值，验签需原文——**设计为加密存储**，用 `AES-256-GCM` 加密，key 来自 env）。
- 时间戳 5 分钟窗口防重放；`X-Nonce` 可选（单机内存去重 5 分钟）。
- 限流：内存令牌桶，按 `appKey` 每分钟 `rateLimit` 次，超限 429。
- 接口：
  - `GET /api/v1/contents?category=&tag=&keyword=&page=&pageSize=` → 仅 PUBLISHED，含摘要/封面/URL。
  - `GET /api/v1/contents/:id` → 详情（含正文）。
  - `GET /api/v1/categories` → 栏目树。
  - `GET /api/v1/recommend/:code` → 推荐位内容。
  - `POST /api/v1/metrics/report` → 埋点上报 `{contentId, pv?, uv?, likes?, shares?}`（按天累加 `ContentMetric`）。
- 文档：`/api-docs` 用 Swagger UI 渲染手写 OpenAPI JSON（`lib/openapi.ts`）。

### 4.9 操作日志与通知

- `log.service.ts`：`logOp(tx, {userId, action, targetType, targetId, before, after})` 在事务内写入，`detail` 存 diff（仅变更字段）。
- 通知：`notify.service.ts` 写 `Notification`；顶栏 Client 组件 30s 轮询 `/api/notifications/unread-count`；邮件/短信通道接口预留（`NotificationChannel`），单机阶段仅站内信。

### 4.10 系统配置

`SystemConfig`（key-value，value JSON）。`lib/config.ts`：启动加载到内存 + 变更时刷新（Action 内调 `reloadConfig()`）。项包括：上传限制、水印、渠道默认、审核超时、敏感词开关、自动发布开关。敏感值（如 API secret 加密密钥）来自 `.env`，不入库。

---

## 5. 关键技术实现要点

### 5.1 Server Action 统一规范

```ts
// server/actions/content.ts
'use server'
export async function updateContent(input: unknown) {
  try {
    const user = await requirePermission('content:article:update')
    const data = contentUpdateSchema.parse(input)
    const r = await contentService.update(data, user.id)
    revalidateTag('content-list'); revalidateTag(`content:${data.id}`)
    return ok(r)
  } catch (e) { return fail(toUserMessage(e)) }
}
```

- 返回统一 `{ ok: boolean, data?: T, error?: string }`。
- 错误体系：`AppError`（`ForbiddenError`/`ValidationError`/`StateError`/`NotFoundError`），Action 层转用户可读消息，**不泄露堆栈**；服务端 pino 记录完整错误。
- 所有写操作带 `requirePermission`；所有输入经 Zod。

### 5.2 SQLite 并发与事务

- 启动执行 `PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;`。
- 写操作使用 `prisma.$transaction(async tx => {...})`；**事务内不做网络/文件 IO 长时间操作**（文件先落盘再写库）。
- 读多写少场景，WAL 支持并发读；worker 与 web 写冲突由 `busy_timeout` 重试。
- 批量操作分批（每批 100）在独立事务，避免长事务锁库。

### 5.3 全文检索

- 内容搜索用 SQLite FTS5 虚拟表 `content_fts(title, summary, body, content='content', content_rowid='rowid')`，触发器同步；Prisma 不支持 FTS，用 `$queryRaw` 查询。
- 迁移中手动创建 FTS 表与触发器（`prisma migrate` 后执行 `scripts/fts.sql`）。
- 搜索 Action 调 `content.service.search(keyword)` 走 FTS，返回 id 列表再 `findMany` 补全（保持 Prisma 类型）。

### 5.4 缓存与重新验证

- 列表/详情用 `unstable_cache` + tag（`content-list`、`content:{id}`、`perm:{userId}`）。
- 写后 `revalidateTag` / `revalidatePath`。
- 开放 API 响应加 `Cache-Control: public, max-age=60` + ETag（内容 `updatedAt`），减轻 DB 压力。

### 5.5 安全

- 全站 HTTPS（反代层）；`next.config.js` 安全头：`X-Frame-Options`、`X-Content-Type-Options`、`Referrer-Policy`、CSP（TipTap 需允许 inline style，谨慎配置）。
- XSS：正文存储 HTML，**展示端做 DOMPurify 白名单清洗**（服务端渲染前 `sanitize-html`），禁止 `script/on*`。
- 上传：MIME + magic number 校验（`file-type`），图片走 sharp 重编码防伪装；文件名 cuid 化防路径穿越；上传目录禁止执行。
- 密码：bcrypt cost 10；登录限流与失败锁定（内存）。
- 操作日志留存 ≥180 天（worker 每日清理超期日志，可配置保留天数）。
- 备份：worker 每日 `sqlite3 .backup` 到 `backups/yyyyMMdd.db`，保留 30 天；上传目录 rsync/打包（单机脚本）。

### 5.6 错误处理与日志

- `lib/logger.ts`：pino，`level` 由 env 控制，生产 JSON 输出到文件 + stdout。
- 全局 `error.tsx`（App Router）展示友好错误页。
- API 错误统一 `{ code, message }`，HTTP 状态码语义化。

### 5.7 部署（单机 PM2）

```js
// ecosystem.config.js
module.exports = {
  apps: [
    { name: 'cms-web', script: 'node_modules/next/dist/bin/next', args: 'start -p 3000',
      instances: 1, env: { NODE_ENV: 'production' } },
    { name: 'cms-worker', script: 'node_modules/.bin/tsx', args: 'scripts/worker.ts',
      instances: 1, env: { NODE_ENV: 'production' } }
  ]
}
```

- 构建：`prisma migrate deploy && prisma generate && next build`；首次 `prisma db seed`。
- 目录权限：`public/uploads` 与 `backups` 可写。
- 反代：Nginx → 3000，静态文件（uploads）可直接由 Nginx 服务提升性能。

---

## 6. 接口清单

### 6.1 Server Actions（内部，按模块）

| 模块 | Action |
|------|--------|
| 内容 | createContent, updateContent, saveDraft, deleteContent, batchDelete, batchMove, copyContent, submitForAudit, rollbackVersion, importContents, exportContents |
| 审核 | auditPass, auditReject, getAuditQueue |
| 发布 | publishNow, schedulePublish, offline, retryFailed |
| 媒体 | uploadMedia(经 API), deleteMedia, updateMedia, batchDeleteMedia |
| 栏目 | createCategory, updateCategory, moveCategory, deleteCategory |
| 模型 | createModel, updateModel, deleteModel |
| 推荐位 | saveSlot, addItems, sortItems, removeItem |
| 评论 | approveComment, rejectComment, deleteComment, replyComment |
| 用户/角色 | createUser, updateUser, disableUser, assignRoles, saveRolePermissions |
| 系统 | saveConfig, saveSensitiveWords(导入), saveWorkflow |
| 通知 | markRead, markAllRead |

### 6.2 开放 API（`/api/v1`）

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | /contents | 内容列表（仅 PUBLISHED） |
| GET | /contents/:id | 内容详情 |
| GET | /categories | 栏目树 |
| GET | /recommend/:code | 推荐位内容 |
| POST | /metrics/report | 埋点上报 |

鉴权头：`X-App-Key`、`X-Timestamp`、`X-Sign`。

---

## 7. 非功能需求落地

| 需求 | 落地方式 |
|------|----------|
| 响应 ≤2s | 列表服务端分页 + 索引；详情缓存；避免 N+1（Prisma `include` 精准） |
| 并发 200 | 单机 SQLite WAL 读并发足够；写操作短事务；worker 分离 |
| 可用性 99.9% | PM2 自动重启；健康检查 `/api/health`（查 DB） |
| 安全 | 见 5.5 |
| 日志留存 180 天 | worker 每日清理，保留天数配置 |
| 备份 | 每日 sqlite backup + 上传目录归档，保留 30 天 |
| 兼容 | Chrome/Edge/Firefox/Safari 近两版本；1366×768+ |
| 可扩展 | 模型/工作流/渠道/存储均接口化 |

---

## 8. 测试与验收

### 8.1 测试策略

- **单元（Vitest）**：Service 层状态机、权限 `buildDataScope`、敏感词、签名校验、Zod schema。
- **集成**：Service + 真实 SQLite（测试库 `file:./test.db`，每用例事务回滚或重置）。
- **E2E（Playwright）**：登录 → 建内容 → 提交 → 审核 → 发布 → 开放 API 拉取 全链路；权限越权用例。
- **覆盖目标**：Service 层 ≥80%，关键 Action 全覆盖。

### 8.2 验收标准

1. P0 功能全部通过（内容/审核/发布/栏目/权限/媒体）。
2. 状态机流转与驳回/定时发布正确。
3. 越权访问被拦截（页面 403、Action 抛错、API 401/403）。
4. 敏感词高亮、引用保护、版本回滚可用。
5. 开放 API 签名/限流生效，文档可访问。
6. 安全扫描无高危；XSS/上传/越权用例通过。
7. 提供操作手册 + OpenAPI 文档。

---
