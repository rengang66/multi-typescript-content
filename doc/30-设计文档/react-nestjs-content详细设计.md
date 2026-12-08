# 内容管理系统（CMS）详细设计文档

## 一、技术基线

| 项 | 选型 |
|---|---|
| 前端 | React 18 + TypeScript + Vite + Ant Design 5 + TanStack Query + Zustand + React Router v6 + react-i18next |
| 富文本 | Tiptap（富文本）+ ByteMD（Markdown） |
| 后端 | NestJS 10 Monorepo，单进程聚合启动，模块化边界 |
| ORM | Prisma（多 datasource，每模块独立 PrismaClient） |
| 数据库 | SQLite（WAL + busy_timeout=5000 + synchronous=NORMAL + FTS5） |
| 认证 | Passport：passport-jwt + passport-local + passport-openidconnect（OIDC） |
| 权限 | CASL（RBAC + 数据权限） |
| 契约 | OpenAPI 3.1 contract-first + Orval + spectral + openapi-diff + Prism mock |
| 调度 | @nestjs/schedule（10s 轮询）+ SQLite scheduled_job 表 + setTimeout 精准触发 |
| 事件 | EventEmitter2（进程内）+ Outbox 表轮询（跨模块最终一致） |
| 缓存 | lru-cache（进程内） |
| 日志 | Pino + traceId（AsyncLocalStorage） |
| 文件 | sharp（图片处理）、exceljs、pdfkit、fluent-ffmpeg（可选） |
| 限流 | Nginx limit_req |
| 部署 | 单机 Docker Compose（Nginx + Node 单进程 + 卷） |

无 Redis、无 MQ、对象存储仅预留接口、AI 图片审核仅预留接口、短信邮件仅预留接口。

## 二、架构

### 2.1 部署拓扑

```
浏览器 --HTTPS--> Nginx(TLS + 静态资源 + /api 反代 + limit_req + /files 媒体反代)
                    |
                    v
        CMS 后端单进程（Node）
        ├ auth 模块
        ├ content 模块
        ├ publish 模块
        ├ media 模块
        ├ interaction 模块
        ├ analytics 模块
        ├ config 模块
        └ scheduler 模块
        |
        ├ /data/db/{auth,content,publish,media,interaction,analytics,config}.db
        ├ /data/media   （本地媒体目录）
        └ /data/backup  （VACUUM INTO 快照）
```

### 2.2 模块边界

| 模块 | 职责 | 独立库 | 契约文件 |
|---|---|---|---|
| auth | 认证/SSO/用户/角色/权限/操作日志/RefreshToken | auth.db | auth.yaml |
| content | 内容/版本/模型/分类标签/审核/敏感词/FTS5 检索 | content.db | content.yaml |
| publish | 发布/栏目/站点/推荐位 | publish.db | publish.yaml |
| media | 媒体资源/StorageAdapter/图片处理/ImageAuditAdapter 占位 | media.db | media.yaml |
| interaction | 评论/通知（站内信 + 通道适配器占位） | interaction.db | interaction.yaml |
| analytics | 埋点/聚合/报表 | analytics.db | analytics.yaml |
| config | 系统配置/第三方配置/热更新 | config.db | config.yaml |
| scheduler | 定时任务调度 + Outbox 投递 + 数据清理 | 共用各库表 | — |

通信规则：模块间强一致查询注入对方 Service 接口（进程内直调）；跨模块状态流转走 Outbox 事件表 + scheduler 轮询投递，消费端按 eventId 幂等；禁止跨库 JOIN，必要时冗余快照字段。

### 2.3 目录结构

```
repo/
  apps/
    admin-web/                 # React 前端
    cms-server/                # NestJS 单应用（聚合各模块）
  libs/
    auth/  content/  publish/  media/  interaction/  analytics/  config/  scheduler/
    common/                    # 日志/异常/拦截器/守卫/工具
  packages/
    contracts/
      openapi/{auth,content,publish,media,interaction,analytics,config}.yaml
      openapi/_shared.yaml
      generated/frontend-sdk/  # Orval 输出
    prisma/
      auth/schema.prisma  content/schema.prisma  publish/schema.prisma
      media/schema.prisma  interaction/schema.prisma  analytics/schema.prisma  config/schema.prisma
      migrations/<module>/...
  nginx/
  docker-compose.yml
```

## 三、认证与权限（auth 模块）

### 3.1 Prisma schema（auth.db）

```prisma
datasource db { provider = "sqlite"; url = env("AUTH_DB_URL") }
generator client { provider = "prisma-client-js"; output = "../generated/auth" }

enum UserStatus { ACTIVE DISABLED }
enum DataScope { ALL SITE CATEGORY SELF }
enum PermType { MENU BUTTON API }

model User {
  id                String     @id @default(cuid())
  username          String     @unique
  passwordHash      String?
  ssoSubject        String?    @unique
  realName          String?
  email             String?
  phone             String?
  deptId            String?
  status            UserStatus @default(ACTIVE)
  failedCount       Int        @default(0)
  lockedUntil       DateTime?
  passwordChangedAt DateTime?
  locale            String     @default("zh-CN")
  roles             UserRole[]
  createdAt         DateTime   @default(now())
  updatedAt         DateTime   @updatedAt
}

model Role {
  id        String           @id @default(cuid())
  code      String           @unique
  name      String
  dataScope DataScope        @default(ALL)
  perms     RolePermission[]
  users     UserRole[]
}

model Permission {
  id       String   @id @default(cuid())
  code     String   @unique
  type     PermType
  parentId String?
}

model RolePermission {
  roleId       String
  permissionId String
  @@id([roleId, permissionId])
}

model UserRole {
  userId String
  roleId String
  @@id([userId, roleId])
}

model RefreshToken {
  id        String   @id @default(cuid())
  userId    String
  tokenHash String   @unique
  expiresAt DateTime
  revoked   Boolean  @default(false)
  createdAt DateTime @default(now())
  @@index([userId])
}

model OperationLog {
  id         String   @id @default(cuid())
  userId     String
  ip         String
  action     String
  targetType String
  targetId   String?
  before     String?
  after      String?
  traceId    String?
  createdAt  DateTime @default(now())
  @@index([userId, createdAt])
  @@index([createdAt])
}
```

### 3.2 认证流程

- 本地登录：`POST /api/v1/auth/login`（username/password/captcha）→ LocalStrategy 校验 → 失败计数 +5 次锁 30min → 签发 Access JWT（15min，payload：sub/roles/perms hash）+ Refresh Token（7d，hash 存 RefreshToken 表，HttpOnly Cookie SameSite=Strict）。
- SSO 登录：`GET /api/v1/auth/sso/login` → passport-openidconnect 重定向 IdP → 回调 `GET /api/v1/auth/sso/callback` → 校验 id_token（issuer/audience/nonce/签名，`openid-client` 发现 `/.well-known/openid-configuration`）→ 按 sub upsert User → 签发本系统 JWT + Refresh。
- 刷新：`POST /api/v1/auth/refresh`（Cookie 中 Refresh）→ 轮换 Refresh（旧 token revoked）。
- 登出：`POST /api/v1/auth/logout` → revoke Refresh → 可选重定向 IdP end_session_endpoint。
- 密码策略：bcrypt cost 12；复杂度校验；90 天强制更换（passwordChangedAt）。

### 3.3 RBAC（CASL）

- 权限码命名：`<module>:<resource>:<action>`，例：`content:content:create`、`content:audit:approve`、`publish:channel:retry`。
- Guard 链：`JwtAuthGuard` → `PermissionsGuard(@RequirePermissions('content:content:create'))` → `AbilityGuard`。
- AbilityGuard 将 DataScope 注入 Prisma where：
  - ALL：无附加条件。
  - SITE：`siteId in (用户授权站点)`。
  - CATEGORY：`categoryId in (授权栏目子树 path LIKE)`。
  - SELF：`creatorId = user.id`。
- 前端 CASL：登录后 `GET /api/v1/auth/me` 返回 `{ user, roles, permissions[], dataScope }`，前端 buildAbility，`<Can I="create" a="Content">` 控制渲染。

### 3.4 操作日志

NestJS Interceptor 拦截写方法（POST/PUT/PATCH/DELETE），提取 before/after（由 controller 显式调用 `logContext.setBefore()`），异步写 OperationLog；scheduler 每日 Cron 清理 >180 天。

## 四、内容模块（content）

### 4.1 Prisma schema（content.db）

```prisma
datasource db { provider = "sqlite"; url = env("CONTENT_DB_URL") }
generator client { provider = "prisma-client-js"; output = "../generated/content" }

enum FieldType { TEXT RICH_TEXT IMAGE VIDEO ATTACHMENT DATE SELECT RELATION }
enum ContentType { ARTICLE GALLERY VIDEO TOPIC NOTICE LINK }
enum BodyFormat { HTML MARKDOWN }
enum ContentStatus { DRAFT PENDING_AUDIT AUDITING REJECTED APPROVED PUBLISHED OFFLINE ARCHIVED }
enum NodeMode { COUNTERSIGN OR_SIGN }
enum AuditResult { APPROVE REJECT }
enum TaskStatus { PENDING DONE CANCELLED }
enum OutboxStatus { PENDING DELIVERED FAILED }

model ContentModel {
  id     String              @id @default(cuid())
  name   String
  code   String              @unique
  fields ContentModelField[]
}

model ContentModelField {
  id             String    @id @default(cuid())
  modelId        String
  name           String
  fieldKey       String
  fieldType      FieldType
  required       Boolean   @default(false)
  defaultValue   String?
  validationRule String?
  sort           Int       @default(0)
  @@unique([modelId, fieldKey])
}

model Content {
  id             String        @id @default(cuid())
  siteId         String
  categoryId     String
  modelId        String
  type           ContentType
  status         ContentStatus @default(DRAFT)
  title          String
  subtitle       String?
  summary        String?
  coverUrl       String?
  author         String?
  source         String?
  body           String?
  bodyFormat     BodyFormat    @default(HTML)
  seoTitle       String?
  seoKeywords    String?
  seoDescription String?
  urlAlias       String?
  isOriginal     Boolean       @default(true)
  weight         Int           @default(0)
  isTop          Boolean       @default(false)
  isRecommend    Boolean       @default(false)
  extFields      String?
  publishAt      DateTime?
  currentVersion Int           @default(1)
  creatorId      String
  deletedAt      DateTime?
  createdAt      DateTime      @default(now())
  updatedAt      DateTime      @updatedAt
  @@index([siteId, categoryId, status])
  @@index([publishAt])
  @@index([creatorId])
}

model ContentVersion {
  id         String   @id @default(cuid())
  contentId  String
  version    Int
  snapshot   String
  operatorId String
  createdAt  DateTime @default(now())
  @@unique([contentId, version])
  @@index([contentId])
}

model Tag {
  id      String       @id @default(cuid())
  name    String       @unique
  useCount Int         @default(0)
  contents ContentTag[]
}

model ContentTag {
  contentId String
  tagId     String
  @@id([contentId, tagId])
  @@index([tagId])
}

model Classification {
  id       String  @id @default(cuid())
  parentId String?
  name     String
  path     String
  sort     Int     @default(0)
  @@index([parentId])
}

model AuditFlow {
  id    String      @id @default(cuid())
  name  String
  scope String
  nodes AuditNode[]
}

model AuditNode {
  id           String   @id @default(cuid())
  flowId       String
  order        Int
  mode         NodeMode
  auditorType  String
  auditorIds   String
  timeoutHours Int?
}

model AuditTask {
  id        String     @id @default(cuid())
  contentId String
  flowId    String
  nodeId    String
  order     Int
  status    TaskStatus @default(PENDING)
  dueAt     DateTime?
  createdAt DateTime   @default(now())
  @@index([status, dueAt])
  @@index([contentId])
}

model AuditRecord {
  id         String      @id @default(cuid())
  taskId     String
  contentId  String
  nodeId     String
  auditorId  String
  result     AuditResult
  comment    String?
  createdAt  DateTime    @default(now())
  @@index([contentId])
}

model SensitiveWord {
  id       String  @id @default(cuid())
  word     String  @unique
  category String?
  level    Int     @default(1)
  block    Boolean @default(false)
}

model OutboxEvent {
  id          String       @id @default(cuid())
  eventType   String
  payload     String
  status      OutboxStatus @default(PENDING)
  retryCount  Int          @default(0)
  createdAt   DateTime     @default(now())
  deliveredAt DateTime?
  @@index([status, createdAt])
}
```

### 4.2 FTS5 迁移脚本（content 模块 migration 内 raw SQL）

```sql
CREATE VIRTUAL TABLE IF NOT EXISTS content_fts USING fts5(
  title, body, tags, content_id UNINDEXED, tokenize='unicode61'
);

CREATE TRIGGER IF NOT EXISTS content_ai AFTER INSERT ON Content BEGIN
  INSERT INTO content_fts(title, body, tags, content_id)
  VALUES (new.title, COALESCE(new.body,''), '', new.id);
END;

CREATE TRIGGER IF NOT EXISTS content_au AFTER UPDATE ON Content BEGIN
  DELETE FROM content_fts WHERE content_id = old.id;
  INSERT INTO content_fts(title, body, tags, content_id)
  VALUES (new.title, COALESCE(new.body,''), '', new.id);
END;

CREATE TRIGGER IF NOT EXISTS content_ad AFTER DELETE ON Content BEGIN
  DELETE FROM content_fts WHERE content_id = old.id;
END;
```

标签同步由 service 在 ContentTag 变更时 `UPDATE content_fts SET tags=? WHERE content_id=?`（`$executeRaw` 参数化）。
检索查询：

```sql
SELECT content_id, snippet(content_fts, 0, '<em>', '</em>', '…', 12) AS title_hl,
       snippet(content_fts, 1, '<em>', '</em>', '…', 24) AS body_hl
FROM content_fts WHERE content_fts MATCH ? ORDER BY rank LIMIT ? OFFSET ?;
```

### 4.3 内容状态机

转移表（service 内 `TRANSITIONS` 常量，非法转移抛 400 `INVALID_TRANSITION`）：

```
DRAFT        -> PENDING_AUDIT
PENDING_AUDIT-> AUDITING | REJECTED | DRAFT(撤回)
AUDITING     -> APPROVED | REJECTED
REJECTED     -> DRAFT | PENDING_AUDIT
APPROVED     -> PUBLISHED | OFFLINE
PUBLISHED    -> OFFLINE
OFFLINE      -> PUBLISHED | ARCHIVED
ARCHIVED     -> (终态)
```

触发规则：
- 提交审核：DRAFT/REJECTED → PENDING_AUDIT，匹配 AuditFlow（按 categoryId/type 匹配 scope），生成首节点 AuditTask，状态 → AUDITING。
- 审核通过：当前节点完成（会签需全通过 / 或签一人通过）→ 下一节点；末节点通过 → APPROVED，写 OutboxEvent `content.approved`。
- 驳回：写 AuditRecord，状态 → REJECTED，通知编辑（interaction 站内信）。
- 发布：publish 模块回调成功 → PUBLISHED；定时发布由 scheduler 触发。
- 下线：OFFLINE；归档：ARCHIVED。

### 4.4 草稿与版本

- `PUT /api/v1/contents/{id}/draft`：仅更新 body/属性，不升版本。
- `POST /api/v1/contents/{id}/versions`：显式保存版本，currentVersion+1，写 ContentVersion 快照（JSON 全量）。
- 提交审核时自动保存版本。
- 版本对比：`GET /versions/diff?from=&to=`，后端 JSON diff（`microdiff`）返回结构化差异。
- 回滚：`POST /versions/{v}/rollback` → 以该版本快照覆盖 Content，currentVersion+1。
- 保留 20 个版本，scheduler Cron 清理。

### 4.5 敏感词

- 启动时加载 SensitiveWord 构建 Trie（内存 LRU 缓存）；变更时重建（config.changed / 敏感词 API 触发 EventEmitter2）。
- `POST /contents/check-sensitive` 返回 `{ hits: [{word, positions[]}], blocked: boolean }`。
- 提交审核时同步检测，block=true 词命中直接拒绝（400 `SENSITIVE_BLOCKED`），level 提示词返回前端高亮。

### 4.6 Outbox 投递

scheduler 每 5s 扫描 content.db（及其他库）`OutboxEvent WHERE status=PENDING` → 按 eventType 分发给注册的 handler（publish 模块 `content.approved`、interaction 模块 `content.published`）→ 成功置 DELIVERED，失败 retryCount+1（>5 置 FAILED 告警）。消费端维护 `processed_event(id)` 表幂等。

## 五、发布模块（publish）

### 5.1 Prisma schema（publish.db）

```prisma
datasource db { provider = "sqlite"; url = env("PUBLISH_DB_URL") }
generator client { provider = "prisma-client-js"; output = "../generated/publish" }

enum Channel { WEB APP MINIAPP H5 THIRD_PARTY }
enum PublishStatus { PENDING SUCCESS FAILED RETRYING PARTIAL OFFLINE }

model Site {
  id     String  @id @default(cuid())
  name   String
  code   String  @unique
  config String?
  status Int     @default(1)
}

model Category {
  id       String  @id @default(cuid())
  siteId   String
  parentId String?
  name     String
  path     String
  url      String?
  template String?
  modelId  String?
  sort     Int     @default(0)
  seoConfig String?
  sortRule String  @default("WEIGHT")
  @@index([siteId, parentId])
  @@index([path])
}

model PublishRecord {
  id            String        @id @default(cuid())
  contentId     String
  channel       Channel
  status        PublishStatus @default(PENDING)
  titleSnapshot String?
  errorMsg      String?
  retryCount    Int           @default(0)
  version       Int           @default(1)
  publishedAt   DateTime?
  createdAt     DateTime      @default(now())
  @@index([contentId, channel])
  @@index([status])
  @@unique([contentId, channel, version])
}

model RecommendSlot {
  id      String          @id @default(cuid())
  siteId  String
  name    String
  position String
  size    String?
  startAt DateTime?
  endAt   DateTime?
  items   RecommendItem[]
}

model RecommendItem {
  id        String @id @default(cuid())
  slotId    String
  contentId String
  sort      Int    @default(0)
  @@index([slotId])
}
```

### 5.2 发布流程

1. 入口：手动 `POST /api/v1/publish` 或 Outbox `content.approved`。
2. 读取站点 config 渠道列表，按 `contentId+channel+version` upsert PublishRecord（PENDING，titleSnapshot）。
3. 若 `publishAt > now`：写 scheduler `ScheduledJob(type='PUBLISH', runAt=publishAt, payload)`，结束。
4. 到点执行：`p-limit(10)` 并发调用 `PublishChannelAdapter.publish(record, contentSnapshot)`。
   - 内置适配器：Web/App/MiniApp/H5 走 HTTP 推送（目标 endpoint 存 config），THIRD_PARTY 为插件接口，默认 NoopAdapter 记录日志并置 SUCCESS（占位）。
   - 成功置 SUCCESS + publishedAt；失败置 FAILED 并写 `ScheduledJob(type='RETRY_PUBLISH', runAt=now+backoff, payload)`，backoff = 30s/2min/10min，最多 3 次。
5. 汇总：全部 SUCCESS → PARTIAL 之外更新 content 状态 PUBLISHED（调 content 模块 service）；部分失败 → PARTIAL，前端可手动重试 `POST /publish/{id}/retry`。
6. 下线：`POST /publish/{contentId}/offline`（可带 offlineAt 定时）→ 各渠道 adapter.offline → PublishRecord OFFLINE → content 状态 OFFLINE。

### 5.3 渠道适配器接口

```ts
export interface PublishChannelAdapter {
  readonly channel: Channel;
  publish(record: PublishRecord, snapshot: ContentSnapshot): Promise<void>;
  offline(contentId: string, version: number): Promise<void>;
  status(contentId: string): Promise<PublishStatus>;
}
// 通过 NestJS provider 注册到 PublishChannelRegistry（Map<Channel, Adapter>）
```

### 5.4 栏目树

- 物化路径 `path`（如 `/1/5/12`）。创建时 `parent.path + '/' + id`。
- 子树查询：`path = ? OR path LIKE ? || '/%'`。
- 迁移：事务内批量 `UPDATE Category SET path = replace(path, oldPrefix, newPrefix) WHERE path LIKE oldPrefix||'/%'`。
- 排序规则在查询侧组装（WEIGHT/createdAt/sort）。

## 六、媒体模块（media）

### 6.1 Prisma schema（media.db）

```prisma
datasource db { provider = "sqlite"; url = env("MEDIA_DB_URL") }
generator client { provider = "prisma-client-js"; output = "../generated/media" }

enum MediaType { IMAGE VIDEO AUDIO DOCUMENT }
enum MediaAuditStatus { SKIPPED PENDING PASS REJECT }

model Folder {
  id       String  @id @default(cuid())
  parentId String?
  name     String
  path     String
  @@index([parentId])
}

model Media {
  id           String           @id @default(cuid())
  name         String
  type         MediaType
  mimeType     String
  size         Int
  url          String
  thumbUrl     String?
  storageDriver String          @default("LOCAL")
  folderId     String?
  tags         String?
  copyright    String?
  width        Int?
  height       Int?
  duration     Int?
  auditStatus  MediaAuditStatus @default(SKIPPED)
  createdAt    DateTime         @default(now())
  @@index([folderId])
  @@index([type])
}

model MediaReference {
  id      String @id @default(cuid())
  mediaId String
  refType String
  refId   String
  @@index([mediaId])
  @@unique([mediaId, refType, refId])
}

model UploadChunk {
  id       String @id @default(cuid())
  uploadId String
  index    Int
  size     Int
  path     String
  @@unique([uploadId, index])
}
```

### 6.2 StorageAdapter 接口（预留对象存储）

```ts
export interface StorageAdapter {
  readonly driver: string;
  put(key: string, stream: Readable, meta: { mime: string; size: number }): Promise<{ url: string }>;
  get(key: string): Promise<Readable>;
  delete(key: string): Promise<void>;
  getUrl(key: string): string;
}
// LocalDiskAdapter：key -> /data/media/<key>，url -> /files/<key>
// 预留 OssAdapter/CosAdapter/S3Adapter（不实现），StorageRegistry 按 config.storageDriver 选择
```

### 6.3 上传与处理

- 小文件（<=5MB）：`POST /api/v1/media/upload` multipart 直传 → 校验 MIME 白名单 + 魔数（`file-type`）→ LocalDiskAdapter.put → 写 Media。
- 大文件分片：`POST /media/upload/init`（返回 uploadId）→ `POST /media/upload/chunk`（index, chunk）→ `POST /media/upload/complete`（合并 UploadChunk → LocalDiskAdapter → Media）。
- 图片处理：上传成功后进程内异步队列（`p-queue` concurrency=2）调用 sharp 生成缩略图（320px）+ 可选压缩/水印/格式转换（参数读 config）→ 更新 thumbUrl。
- 引用登记：content 保存时解析 body 中 `data-media-id` 属性，调 media `PUT /media/references`（批量 add/remove）。
- 删除保护：`DELETE /media/{id}` 前查 MediaReference，存在返回 409 + 引用列表。
- ImageAuditAdapter 预留：

```ts
export interface ImageAuditAdapter { audit(media: Media): Promise<MediaAuditStatus>; }
// NoopImageAudit 返回 SKIPPED，预留 Tencent/Aliyun 实现位
```

## 七、互动模块（interaction）

### 7.1 Prisma schema（interaction.db）

```prisma
datasource db { provider = "sqlite"; url = env("INTERACTION_DB_URL") }
generator client { provider = "prisma-client-js"; output = "../generated/interaction" }

enum CommentStatus { PENDING APPROVED BLOCKED DELETED }

model Comment {
  id        String        @id @default(cuid())
  contentId String
  parentId  String?
  userId    String
  content   String
  status    CommentStatus @default(PENDING)
  ip        String?
  createdAt DateTime      @default(now())
  @@index([contentId, status])
  @@index([status])
}

model CommentReport {
  id        String   @id @default(cuid())
  commentId String
  userId    String
  reason    String
  status    String   @default("PENDING")
  createdAt DateTime @default(now())
}

model Notification {
  id        String   @id @default(cuid())
  userId    String
  type      String
  titleKey  String
  titleArgs String?
  bodyKey   String?
  bodyArgs  String?
  channel   String   @default("INBOX")
  read      Boolean  @default(false)
  createdAt DateTime @default(now())
  @@index([userId, read])
}
```

### 7.2 通知通道适配器（预留短信/邮件）

```ts
export interface NotificationChannelAdapter {
  readonly channel: 'INBOX' | 'EMAIL' | 'SMS';
  send(userId: string, msg: { titleKey: string; titleArgs?: any; bodyKey?: string; bodyArgs?: any }): Promise<void>;
}
// InboxAdapter：写 Notification 表（真实可用）
// EmailAdapter / SmsAdapter：默认 LogAdapter（仅 Pino 记录），预留实现位
// NotificationDispatcher 按站点配置的通道列表分发
```

- 评论模式按站点 config（`comment.mode = PRE_AUDIT | POST_AUDIT`）。PRE_AUDIT → 新建 PENDING；POST_AUDIT → APPROVED。敏感词通过 content `checkSensitive` 内部调用。
- 通知事件：audit.task.created、audit.result、publish.result、system.announcement，通过 EventEmitter2 进程内 + Outbox 跨模块。

## 八、统计模块（analytics）

### 8.1 Prisma schema（analytics.db）

```prisma
datasource db { provider = "sqlite"; url = env("ANALYTICS_DB_URL") }
generator client { provider = "prisma-client-js"; output = "../generated/analytics" }

model EventLog {
  id         String   @id @default(cuid())
  contentId  String
  eventType  String
  siteId     String?
  channel    String?
  occurredAt DateTime @default(now())
  @@index([contentId, eventType])
  @@index([occurredAt])
}

model DailyStat {
  id      String @id @default(cuid())
  date    String
  dimension String
  dimKey  String
  metrics String
  @@unique([date, dimension, dimKey])
}

model ProductionStat {
  id           String @id @default(cuid())
  date         String
  categoryId   String?
  editorId     String?
  publishCount Int    @default(0)
  auditCount   Int    @default(0)
  approveCount Int    @default(0)
  rejectCount  Int    @default(0)
  @@unique([date, categoryId, editorId])
}
```

### 8.2 聚合与报表

- 埋点：`POST /api/v1/analytics/events`（批量 <=500），写 EventLog。
- 聚合 Job（scheduler Cron）：每小时聚合 EventLog → DailyStat；每日聚合 content 模块审核/发布数据（跨模块查询通过 content service 接口）→ ProductionStat。
- 报表导出：`POST /api/v1/analytics/reports`（type/dateRange）→ 同步小报表 exceljs/pdfkit 生成到 /data/report → 返回下载 URL；大数据量写 ScheduledJob 异步生成。
- 看板：`GET /analytics/dashboard?range=` 读 DailyStat/ProductionStat 聚合。

## 九、配置模块（config）与调度（scheduler）

### 9.1 config schema（config.db）

```prisma
datasource db { provider = "sqlite"; url = env("CONFIG_DB_URL") }
generator client { provider = "prisma-client-js"; output = "../generated/config" }

model SystemConfig {
  key       String   @id
  value     String
  group     String
  encrypted Boolean  @default(false)
  updatedAt DateTime @updatedAt
}

model ScheduledJob {
  id         String   @id @default(cuid())
  type       String
  payload    String
  runAt      DateTime
  status     String   @default("PENDING")
  retryCount Int      @default(0)
  lastError  String?
  createdAt  DateTime @default(now())
  @@index([status, runAt])
}
```

- 配置键规范：`auth.oidc.issuer`、`storage.driver`、`upload.maxSize`、`watermark.enabled`、`comment.mode`、`audit.timeoutHours`、`notify.channels` 等。
- 加密：`encrypted=true` 字段 AES-256-GCM（key 来自 `ENCRYPT_KEY` 环境变量）。
- 热更新：更新写库后 `eventEmitter.emit('config.changed', keys)`，各模块监听刷新内存缓存。
- OIDC 配置：`auth.oidc.{issuer,clientId,clientSecret,redirectUri,scopes}`。

### 9.2 scheduler

- `@nestjs/schedule` Interval 10s：`SELECT * FROM ScheduledJob WHERE status='PENDING' AND runAt <= now()`（每库连接执行，`busy_timeout` 防锁）。
- 到期任务按 type 分发到 `JobHandlerRegistry`（PUBLISH/OFFLINE/RETRY_PUBLISH/AUDIT_TIMEOUT/CLEANUP/REPORT）。
- 10s 内到期任务用 `setTimeout` 精准触发（避免抖动），轮询兜底。
- 重启恢复：启动扫描 PENDING 重新入调度。
- Outbox 投递：Interval 5s 扫描各库 OutboxEvent PENDING → 分发 handler。
- 清理 Cron（每日 03:00）：
  - content：版本 >20 删除；软删 >30 天物理删（级联版本/标签/引用/评论归档）。
  - auth：OperationLog >180 天；过期/ revoked RefreshToken >7 天。
  - publish：PublishRecord >1 年。
  - interaction：Notification 已读 >90 天。
  - media：UploadChunk 未完成 >24h。

## 十、OpenAPI 契约

### 10.1 文件与生成

- `packages/contracts/openapi/_shared.yaml`：ErrorResponse、PageQuery、PageResult、securitySchemes（bearerAuth、apiKeyAuth）。
- 各模块 yaml 引用 shared。CI：spectral lint → openapi-diff（主干对比，破坏性变更阻断）→ Orval 生成 `frontend-sdk`（TanStack Query hooks + TS 类型）→ 后端 `nestjs-zod` 从契约生成请求校验 schema。

### 10.2 统一约定

响应包络：

```json
{ "code": 0, "messageKey": "common.success", "data": {}, "traceId": "..." }
```

错误：`code` 非 0，`messageKey` 为 i18n key，`data` 可含 `{ args: {...} }`。分页：`{ list, total, page, pageSize }`。

错误码段：1xxxx auth、2xxxx content、3xxxx publish、4xxxx media、5xxxx interaction、6xxxx analytics、7xxxx config、9xxxx common。

鉴权：`security: [{ bearerAuth: [] }]`；对外开放 API 支持 `apiKeyAuth`（header `X-Api-Key`）。

### 10.3 主要端点清单

auth：`POST /auth/login`、`GET /auth/sso/login`、`GET /auth/sso/callback`、`POST /auth/refresh`、`POST /auth/logout`、`GET /auth/me`、CRUD `/users`、`/roles`、`/permissions`、`GET /operation-logs`。

content：CRUD `/contents`、`PUT /contents/{id}/draft`、`POST /contents/{id}/submit`、`POST /contents/{id}/publish`、`GET /contents/search`、`POST /contents/check-sensitive`、`GET /contents/{id}/versions`、`GET /contents/{id}/versions/diff`、`POST /contents/{id}/versions/{v}/rollback`、CRUD `/content-models`、`/classifications`、`/tags`、`/audit-flows`、`GET /audit/tasks`、`POST /audit/tasks/{id}/approve`、`POST /audit/tasks/{id}/reject`、`GET /audit/records`、CRUD `/sensitive-words`。

publish：CRUD `/sites`、`/categories`（含 `/categories/{id}/move`）、`POST /publish`、`POST /publish/{contentId}/offline`、`POST /publish/{id}/retry`、`GET /publish/records`、CRUD `/recommend-slots`、`PUT /recommend-slots/{id}/items`。

media：`POST /media/upload`、`POST /media/upload/init|chunk|complete`、CRUD `/media`、`POST /media/{id}/crop`、`PUT /media/references`、CRUD `/media/folders`。

interaction：`GET /comments`、`POST /comments/{id}/approve|block|reply`、`POST /comment-reports/{id}/handle`、`GET /notifications`、`POST /notifications/read`。

analytics：`POST /analytics/events`、`GET /analytics/dashboard`、`GET /analytics/production`、`POST /analytics/reports`。

config：CRUD `/configs`、`GET /configs/{group}`、`GET /health`、`GET /scheduled-jobs`。

## 十一、前端（admin-web）

### 11.1 结构

```
src/
  api/            # Orval 生成
  features/{auth,content,audit,publish,media,interaction,analytics,system}/
  components/     # Can、DataTable、RichEditor、MediaPicker、StatusTag
  layouts/        # MainLayout、AuthLayout
  stores/         # authStore(Zustand)、uiStore
  hooks/          # useAbility、useTableQuery、useScheduledSave
  routes/         # createBrowserRouter + 权限路由守卫
  i18n/{index.ts, locales/{zh-CN,en-US}/<ns>.json}
```

### 11.2 关键实现

- 鉴权：`authStore` 存 access（内存）+ 用户权限；`useAbility` 基于 CASL 构建；`<Can I="create" a="Content">` 控按钮；路由守卫按权限码拦截。
- 请求：Orval 生成 hooks + 统一 axios 拦截器（注入 Authorization、401 触发 refresh、错误 messageKey → `t()`）。
- 富文本 Tiptap 自定义扩展：ImageUpload（对接 media 上传，插入 `data-media-id`）、VideoEmbed、CodeBlock、Table、Markdown 切换（ByteMD）。
- 草稿自动保存：编辑器 debounce 30s + 失焦调 `PUT /contents/{id}/draft`，保存状态提示。
- 版本对比：diff 视图（`react-diff-viewer-continued`）。
- 预览：iframe `/preview/{id}?viewport=pc|mobile`。
- 列表：AntD Table `virtual` + 服务端分页筛选；URL query 同步（`useSearchParams`）。
- 移动端审批：`/m/audit` 独立路由，响应式，复用审核 API。
- i18n：react-i18next + 语言包按 feature 命名空间懒加载；语言切换写 localStorage + `PUT /users/me`（locale）；AntD ConfigProvider locale 同步；后端 messageKey 前端 `t()`；枚举 code 前端映射（`t('enum.contentStatus.DRAFT')`）；日期 `Intl.DateTimeFormat`。
- 看板：ECharts（`echarts-for-react`）。

## 十二、横切

### 12.1 安全

- Nginx：TLS 1.2+、HSTS、CSP（`default-src 'self'; img-src 'self' data:; script-src 'self'`）、`limit_req_zone $binary_remote_addr zone=api:10m rate=20r/s`（登录 5r/s）。
- 认证：见 §3.2；JWT Header 传递；Refresh 走 HttpOnly Cookie SameSite=Strict。
- XSS：富文本入库前 `sanitize-html`（白名单标签/属性，保留 `data-media-id`）。
- 上传：MIME 白名单 + `file-type` 魔数 + 大小限制（config.upload.maxSize）；文件存 /data/media，Nginx `/files/` 反代 `add_header Content-Disposition attachment` 对非图片类，禁用脚本执行。
- 敏感数据：clientSecret/phone/email AES-256-GCM（encrypted 字段）。
- 操作日志：全量写操作 ≥180 天。

### 12.2 日志与健康

- Pino：`level` 环境配置；每条日志含 traceId（AsyncLocalStorage，Nginx 透传 `X-Request-Id`）。
- `/health`（terminus）：检查 7 个 SQLite 可读、磁盘空间、媒体目录可写。

### 12.3 备份与恢复

- scheduler 每小时 Cron：对各库执行 `VACUUM INTO '/data/backup/<module>-<ts>.db'`；媒体目录 `rsync -a --link-dest` 增量。
- 保留：24 小时级 + 7 日级 + 4 周级。RPO<=1h。
- 恢复脚本 `scripts/restore.sh <ts>`：停止服务 → 复制快照到 /data/db → 启动。RTO<=4h。

### 12.4 SQLite 调优

每 PrismaClient 初始化后执行：

```sql
PRAGMA journal_mode=WAL;
PRAGMA busy_timeout=5000;
PRAGMA synchronous=NORMAL;
PRAGMA foreign_keys=ON;
```

写操作每模块 `p-queue({ concurrency: 1 })` 串行化，避免 SQLITE_BUSY。

## 十三、部署（docker-compose.yml）

```yaml
services:
  nginx:
    image: nginx:alpine
    ports: ["80:80", "443:443"]
    volumes:
      - ./nginx/conf.d:/etc/nginx/conf.d:ro
      - ./apps/admin-web/dist:/usr/share/nginx/html:ro
      - ./certs:/etc/nginx/certs:ro
      - media:/data/media:ro
    depends_on: [cms]
  cms:
    build: { context: ., dockerfile: apps/cms-server/Dockerfile }
    environment:
      - NODE_ENV=production
      - AUTH_DB_URL=file:/data/db/auth.db
      - CONTENT_DB_URL=file:/data/db/content.db
      - PUBLISH_DB_URL=file:/data/db/publish.db
      - MEDIA_DB_URL=file:/data/db/media.db
      - INTERACTION_DB_URL=file:/data/db/interaction.db
      - ANALYTICS_DB_URL=file:/data/db/analytics.db
      - CONFIG_DB_URL=file:/data/db/config.db
      - MEDIA_ROOT=/data/media
      - BACKUP_DIR=/data/backup
      - JWT_SECRET=${JWT_SECRET}
      - ENCRYPT_KEY=${ENCRYPT_KEY}
      - LOG_LEVEL=info
    volumes:
      - db:/data/db
      - media:/data/media
      - backup:/data/backup
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://localhost:3000/health"]
      interval: 30s
      retries: 3
volumes: { db: {}, media: {}, backup: {} }
```

启动命令：`prisma migrate deploy`（各模块）→ 执行 FTS5 raw SQL 迁移 → `node dist/main.js`。

## 十四、测试

| 类型 | 工具 | 覆盖 |
|---|---|---|
| 单元 | Jest | service/状态机/敏感词 Trie/适配器 |
| 契约 | Supertest + 契约 schema 校验（`jest-openapi`） | 所有端点响应符合 OpenAPI |
| 集成 | Testcontainers + mock OIDC provider（`oidc-provider`） | SSO 回调、Outbox 投递、定时发布 |
| E2E | Playwright | 创作→审核→发布→下线主流程、i18n 切换、移动审批 |
| 性能 | k6 | 200 并发编辑、批量发布 100 条、10MB 图片上传 |
| 安全 | OWASP ZAP + npm audit | 无高危 |

## 十五、里程碑

| 阶段 | 交付 |
|---|---|
| M1 | 契约评审、Monorepo 脚手架、auth（OIDC+本地+RBAC）、前端框架+i18n |
| M2 | content 创作/版本/状态机/FTS5、Tiptap 编辑器 |
| M3 | 审核引擎+敏感词、scheduler+Outbox、publish（栏目/站点/发布/定时） |
| M4 | media（StorageAdapter/图片处理）、推荐位、interaction（评论/站内信） |
| M5 | analytics、config 热更新、联调压测 |
| M6 | 安全测试、UAT、文档（中英操作手册 + Swagger） |

## 十六、验收映射

| 验收项 | 手段 |
|---|---|
| 功能 P0/P1/P2 | Jest + Supertest 契约测试 + Playwright E2E |
| 性能 3.1 | k6 压测报告 |
| 安全无高危 | ZAP + 依赖审计报告 |
| SSO/存储联调 | mock OIDC 集成测试 + LocalDiskAdapter 集成测试；对象存储接口单测 |
| 文档 | Swagger UI（契约聚合）+ 中英操作手册 |
| UAT | 用户验收脚本 |