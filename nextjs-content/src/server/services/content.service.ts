import type { Content, Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'
import { ConflictError, NotFoundError, StateError, ValidationError } from '@/lib/errors'
import { parseJson, toJson } from '@/lib/json'
import { dataScopeToContentWhere, type DataScope } from '@/lib/rbac'
import { extractMediaIds, stripHtml } from '@/lib/sanitize'
import { scanSensitiveWords } from '@/lib/sensitive'
import { canTransition, type ContentStatus, CONTENT_STATUS_TRANSITIONS } from '@/lib/validators/enums'
import { buildModelSchema, fieldDefsSchema, type FieldDef } from '@/lib/validators/model'
import { getConfig } from '@/lib/config'
import type { ContentInput } from '@/lib/validators/content'
import { logOp } from './log.service'
import { notifyMany } from './notify.service'
import { evaluateCurrentStep, resolveWorkflow } from './workflow.service'
import { findUserIdsByRoleCodes } from './user.service'
import type { DbClient } from './types'

/** 列表/详情统一 include */
const contentInclude = {
  category: { select: { id: true, name: true, slug: true, siteId: true } },
  model: { select: { id: true, name: true, label: true, fields: true } },
  tags: { include: { tag: true } }
} satisfies Prisma.ContentInclude

const versionSnapshotFields = [
  'title',
  'subtitle',
  'summary',
  'coverUrl',
  'body',
  'bodyFormat',
  'extraFields',
  'author',
  'source',
  'isOriginal',
  'keywords',
  'seoTitle',
  'seoKeywords',
  'seoDescription',
  'urlAlias'
] as const

export interface ContentListQuery {
  page: number
  pageSize: number
  status?: ContentStatus
  categoryId?: string
  keyword?: string
}

/** 内容列表（服务端分页 + 状态/栏目/关键词筛选 + 数据权限） */
export async function listContents(query: ContentListQuery, scope: DataScope) {
  const where: Prisma.ContentWhereInput = {
    deletedAt: null,
    ...dataScopeToContentWhere(scope)
  }
  if (query.status) where.status = query.status
  if (query.categoryId) where.categoryId = query.categoryId
  if (query.keyword) {
    where.OR = [
      { title: { contains: query.keyword } },
      { summary: { contains: query.keyword } },
      { keywords: { contains: query.keyword } }
    ]
  }
  const [rows, total] = await Promise.all([
    prisma.content.findMany({
      where,
      include: contentInclude,
      orderBy: [{ isTop: 'desc' }, { weight: 'desc' }, { createdAt: 'desc' }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize
    }),
    prisma.content.count({ where })
  ])
  return {
    items: rows.map((row) => ({ ...row, tagNames: row.tags.map((t) => t.tag.name) })),
    total,
    page: query.page,
    pageSize: query.pageSize
  }
}

/** 按 ID 获取内容（可附加数据权限过滤） */
export async function getContentById(id: string, scope?: DataScope) {
  const where: Prisma.ContentWhereInput = { id, deletedAt: null }
  if (scope) Object.assign(where, dataScopeToContentWhere(scope))
  const content = await prisma.content.findFirst({
    where,
    include: {
      ...contentInclude,
      versions: { orderBy: { version: 'desc' }, take: 20 },
      audits: { orderBy: { createdAt: 'desc' }, take: 20 },
      publishes: { orderBy: { createdAt: 'desc' }, take: 50 }
    }
  })
  if (!content) return null
  return { ...content, tagNames: content.tags.map((t) => t.tag.name) }
}

/** 编辑页所需数据（含模型字段定义） */
export async function getContentForEdit(id: string) {
  const content = await prisma.content.findFirst({
    where: { id, deletedAt: null },
    include: { ...contentInclude, versions: { orderBy: { version: 'desc' }, take: 20 } }
  })
  if (!content) throw new NotFoundError('内容不存在')
  return content
}

/** 校验模型动态字段 */
function assertExtraFields(fieldsJson: string, extra: Record<string, unknown> | undefined): void {
  const fields = parseJson<FieldDef[]>(fieldsJson, fieldDefsSchema, [])
  const schema = buildModelSchema(fields)
  const result = schema.safeParse(extra ?? {})
  if (!result.success) {
    const issue = result.error.issues[0]
    throw new ValidationError(`自定义字段校验失败：${issue?.path.join('.') ?? ''} ${issue?.message ?? ''}`)
  }
}

/** 覆盖式设置内容标签 */
async function setTags(db: DbClient, contentId: string, tags: string[]): Promise<void> {
  await db.contentTag.deleteMany({ where: { contentId } })
  for (const name of [...new Set(tags.map((t) => t.trim()).filter(Boolean))]) {
    const tag = await db.tag.upsert({ where: { name }, create: { name }, update: {} })
    await db.contentTag.create({ data: { contentId, tagId: tag.id } })
  }
}

/** 重建内容对媒体的引用（data-media-id 提取） */
export async function rebuildMediaReferences(db: DbClient, contentId: string, body: string): Promise<void> {
  await db.mediaReference.deleteMany({ where: { refType: 'CONTENT', refId: contentId } })
  const ids = extractMediaIds(body)
  if (ids.length > 0) {
    await db.mediaReference.createMany({
      data: ids.map((mediaId) => ({ mediaId, refType: 'CONTENT', refId: contentId }))
    })
  }
}

/**
 * 状态机唯一出口：校验前置状态后流转，并写操作日志
 * 所有内容状态变化必须经过本函数
 */
export async function transitionStatus(
  db: DbClient,
  contentId: string,
  to: ContentStatus,
  options?: { userId?: string; allowFrom?: ContentStatus[]; data?: Prisma.ContentUpdateInput }
) {
  const content = await db.content.findFirst({ where: { id: contentId, deletedAt: null } })
  if (!content) throw new NotFoundError('内容不存在')
  const from = content.status as ContentStatus
  if (options?.allowFrom && !options.allowFrom.includes(from)) {
    throw new StateError(`当前状态 ${from} 不允许执行该操作`)
  }
  if (!canTransition(from, to)) {
    throw new StateError(`内容状态不允许从 ${from} 流转到 ${to}`)
  }
  const updated = await db.content.update({
    where: { id: contentId },
    data: { status: to, updatedBy: options?.userId ?? content.updatedBy, ...(options?.data ?? {}) }
  })
  await logOp(db, {
    userId: options?.userId ?? null,
    action: `content.transition.${to}`,
    targetType: 'Content',
    targetId: contentId,
    before: { status: from },
    after: { status: to }
  })
  return updated
}

/** 新建内容 */
export async function createContent(input: ContentInput, userId: string) {
  const category = await prisma.category.findFirst({
    where: { id: input.categoryId, deletedAt: null },
    include: { model: true }
  })
  if (!category) throw new NotFoundError('栏目不存在')
  if (!category.modelId || !category.model) throw new ValidationError('栏目未绑定内容模型')
  assertExtraFields(category.model.fields, input.extraFields)

  const created = await prisma.$transaction(async (tx) => {
    const content = await tx.content.create({
      data: {
        siteId: category.siteId,
        categoryId: category.id,
        modelId: category.modelId as string,
        title: input.title,
        subtitle: input.subtitle || null,
        summary: input.summary || null,
        coverUrl: input.coverUrl || null,
        body: input.body,
        bodyFormat: input.bodyFormat,
        extraFields: toJson(input.extraFields),
        author: input.author || null,
        source: input.source || null,
        isOriginal: input.isOriginal,
        keywords: input.keywords || null,
        seoTitle: input.seoTitle || null,
        seoKeywords: input.seoKeywords || null,
        seoDescription: input.seoDescription || null,
        urlAlias: input.urlAlias || null,
        weight: input.weight,
        isTop: input.isTop,
        isRecommend: input.isRecommend,
        publishAt: input.publishAt ?? null,
        offlineAt: input.offlineAt ?? null,
        createdBy: userId,
        updatedBy: userId
      }
    })
    await setTags(tx, content.id, input.tags)
    await rebuildMediaReferences(tx, content.id, input.body)
    await logOp(tx, {
      userId,
      action: 'content.create',
      targetType: 'Content',
      targetId: content.id,
      after: { title: content.title, categoryId: content.categoryId }
    })
    return content
  })
  return created
}

/** 更新内容（审核中禁止编辑） */
export async function updateContent(input: ContentInput & { id: string }, userId: string) {
  const existing = await prisma.content.findFirst({
    where: { id: input.id, deletedAt: null },
    include: { category: { include: { model: true } } }
  })
  if (!existing) throw new NotFoundError('内容不存在')
  if (existing.status === 'PENDING') throw new StateError('审核中的内容不可编辑，请先撤回或等待审核结果')

  let category = existing.category
  if (input.categoryId !== existing.categoryId) {
    const next = await prisma.category.findFirst({
      where: { id: input.categoryId, deletedAt: null },
      include: { model: true }
    })
    if (!next) throw new NotFoundError('目标栏目不存在')
    category = next
  }
  if (!category.model) throw new ValidationError('栏目未绑定内容模型')
  assertExtraFields(category.model.fields, input.extraFields)

  const updated = await prisma.$transaction(async (tx) => {
    const content = await tx.content.update({
      where: { id: input.id },
      data: {
        siteId: category.siteId,
        categoryId: category.id,
        modelId: category.modelId as string,
        title: input.title,
        subtitle: input.subtitle || null,
        summary: input.summary || null,
        coverUrl: input.coverUrl || null,
        body: input.body,
        bodyFormat: input.bodyFormat,
        extraFields: toJson(input.extraFields),
        author: input.author || null,
        source: input.source || null,
        isOriginal: input.isOriginal,
        keywords: input.keywords || null,
        seoTitle: input.seoTitle || null,
        seoKeywords: input.seoKeywords || null,
        seoDescription: input.seoDescription || null,
        urlAlias: input.urlAlias || null,
        weight: input.weight,
        isTop: input.isTop,
        isRecommend: input.isRecommend,
        publishAt: input.publishAt ?? null,
        offlineAt: input.offlineAt ?? null,
        updatedBy: userId
      }
    })
    await setTags(tx, content.id, input.tags)
    await rebuildMediaReferences(tx, content.id, input.body)
    await logOp(tx, {
      userId,
      action: 'content.update',
      targetType: 'Content',
      targetId: content.id,
      before: { title: existing.title, categoryId: existing.categoryId },
      after: { title: content.title, categoryId: content.categoryId }
    })
    return content
  })
  return updated
}

/** 草稿自动保存（不产生版本、不改 currentVersion） */
export async function saveDraft(
  input: Partial<ContentInput> & { id?: string },
  userId: string
): Promise<{ id: string }> {
  if (input.id) {
    const existing = await prisma.content.findFirst({ where: { id: input.id, deletedAt: null } })
    if (!existing) throw new NotFoundError('内容不存在')
    if (!['DRAFT', 'REJECTED'].includes(existing.status)) {
      throw new StateError('仅草稿或已驳回内容可自动保存')
    }
    await prisma.content.update({
      where: { id: input.id },
      data: {
        title: input.title,
        subtitle: input.subtitle,
        summary: input.summary,
        coverUrl: input.coverUrl,
        body: input.body,
        bodyFormat: input.bodyFormat,
        extraFields: input.extraFields ? toJson(input.extraFields) : undefined,
        publishAt: input.publishAt ?? undefined,
        offlineAt: input.offlineAt ?? undefined,
        updatedBy: userId
      }
    })
    if (typeof input.body === 'string') {
      await prisma.$transaction((tx) => rebuildMediaReferences(tx, input.id as string, input.body as string))
    }
    return { id: input.id }
  }

  if (!input.categoryId) throw new ValidationError('新建草稿需要先选择栏目')
  const category = await prisma.category.findFirst({
    where: { id: input.categoryId, deletedAt: null },
    include: { model: true }
  })
  if (!category || !category.modelId) throw new ValidationError('栏目不存在或未绑定内容模型')
  const created = await prisma.content.create({
    data: {
      siteId: category.siteId,
      categoryId: category.id,
      modelId: category.modelId,
      title: input.title || '未命名草稿',
      body: input.body || '<p></p>',
      bodyFormat: input.bodyFormat ?? 'HTML',
      summary: input.summary || null,
      coverUrl: input.coverUrl || null,
      extraFields: input.extraFields ? toJson(input.extraFields) : null,
      createdBy: userId,
      updatedBy: userId
    }
  })
  return { id: created.id }
}

/** 软删除内容 */
export async function deleteContent(id: string, userId: string): Promise<void> {
  const existing = await prisma.content.findFirst({ where: { id, deletedAt: null } })
  if (!existing) throw new NotFoundError('内容不存在')
  await prisma.$transaction(async (tx) => {
    await tx.content.update({ where: { id }, data: { deletedAt: new Date(), updatedBy: userId } })
    await logOp(tx, {
      userId,
      action: 'content.delete',
      targetType: 'Content',
      targetId: id,
      before: { title: existing.title, status: existing.status }
    })
  })
}

/** 批量软删除（每批 100 条独立事务） */
export async function batchDelete(ids: string[], userId: string): Promise<number> {
  let count = 0
  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100)
    const result = await prisma.$transaction(async (tx) => {
      const updated = await tx.content.updateMany({
        where: { id: { in: chunk }, deletedAt: null },
        data: { deletedAt: new Date(), updatedBy: userId }
      })
      await logOp(tx, { userId, action: 'content.batchDelete', targetType: 'Content', after: { ids: chunk } })
      return updated.count
    })
    count += result
  }
  return count
}

/** 批量移动栏目（每批 100 条独立事务） */
export async function batchMove(ids: string[], categoryId: string, userId: string): Promise<number> {
  const category = await prisma.category.findFirst({ where: { id: categoryId, deletedAt: null } })
  if (!category) throw new NotFoundError('目标栏目不存在')
  let count = 0
  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100)
    count += await prisma.$transaction(async (tx) => {
      const updated = await tx.content.updateMany({
        where: { id: { in: chunk }, deletedAt: null, status: { in: ['DRAFT', 'REJECTED'] } },
        data: { categoryId, siteId: category.siteId, updatedBy: userId }
      })
      await logOp(tx, {
        userId,
        action: 'content.batchMove',
        targetType: 'Content',
        after: { ids: chunk, categoryId }
      })
      return updated.count
    })
  }
  return count
}

/** 复制内容为草稿 */
export async function copyContent(id: string, userId: string) {
  const source = await prisma.content.findFirst({ where: { id, deletedAt: null } })
  if (!source) throw new NotFoundError('内容不存在')
  return prisma.$transaction(async (tx) => {
    const created = await tx.content.create({
      data: {
        siteId: source.siteId,
        categoryId: source.categoryId,
        modelId: source.modelId,
        title: `${source.title}（副本）`,
        subtitle: source.subtitle,
        summary: source.summary,
        coverUrl: source.coverUrl,
        body: source.body,
        bodyFormat: source.bodyFormat,
        extraFields: source.extraFields,
        author: source.author,
        source: source.source,
        isOriginal: source.isOriginal,
        keywords: source.keywords,
        seoTitle: source.seoTitle,
        seoKeywords: source.seoKeywords,
        seoDescription: source.seoDescription,
        urlAlias: null,
        status: 'DRAFT',
        createdBy: userId,
        updatedBy: userId
      }
    })
    const tagRows = await tx.contentTag.findMany({ where: { contentId: id } })
    if (tagRows.length > 0) {
      await tx.contentTag.createMany({ data: tagRows.map((t) => ({ contentId: created.id, tagId: t.tagId })) })
    }
    await rebuildMediaReferences(tx, created.id, created.body)
    await logOp(tx, {
      userId,
      action: 'content.copy',
      targetType: 'Content',
      targetId: created.id,
      before: { sourceId: id },
      after: { title: created.title }
    })
    return created
  })
}

/** 生成版本快照并保留最近 20 个 */
async function createVersionSnapshot(tx: DbClient, content: Content, userId: string): Promise<number> {
  const snapshotData: Record<string, unknown> = {}
  for (const key of versionSnapshotFields) snapshotData[key] = content[key]

  const existing = await tx.contentVersion.findFirst({
    where: { contentId: content.id, version: content.currentVersion }
  })
  const version = existing ? content.currentVersion + 1 : content.currentVersion
  await tx.contentVersion.create({
    data: { contentId: content.id, version, snapshot: JSON.stringify(snapshotData), createdBy: userId }
  })
  await tx.content.update({ where: { id: content.id }, data: { currentVersion: version } })

  const overflow = await tx.contentVersion.findMany({
    where: { contentId: content.id },
    orderBy: { version: 'desc' },
    skip: 20,
    select: { id: true }
  })
  if (overflow.length > 0) {
    await tx.contentVersion.deleteMany({ where: { id: { in: overflow.map((o) => o.id) } } })
  }
  return version
}

/** 提交审核：敏感词检测（不阻断）+ 版本 + 状态流转 + 通知审核人 */
export async function submitForAudit(contentId: string, userId: string) {
  const sensitiveEnabled = await getConfig<boolean>('sensitive.enabled')
  const words = sensitiveEnabled
    ? (await prisma.sensitiveWord.findMany({ where: { enabled: true } })).map((w) => w.word)
    : []

  return prisma.$transaction(async (tx) => {
    const content = await tx.content.findFirst({
      where: { id: contentId, deletedAt: null },
      include: { category: true }
    })
    if (!content) throw new NotFoundError('内容不存在')
    if (!canTransition(content.status, 'PENDING')) {
      throw new StateError(`当前状态 ${content.status} 不可提交审核`)
    }

    const hits = scanSensitiveWords(`${content.title}\n${stripHtml(content.body)}`, words)
    await createVersionSnapshot(tx, content, userId)
    await transitionStatus(tx, contentId, 'PENDING', {
      userId,
      data: { submitAt: new Date() }
    })

    const workflow = await resolveWorkflow(tx, content.categoryId)
    const evaluation = await evaluateCurrentStep(tx, contentId, workflow)
    let auditorCount = 0
    if (evaluation.step) {
      const auditorIds = await findUserIdsByRoleCodes(tx, evaluation.step.roleCodes)
      auditorCount = auditorIds.length
      await notifyMany(tx, auditorIds, {
        title: '待审核内容',
        body: `《${content.title}》已提交审核，请及时处理`,
        type: 'AUDIT',
        link: '/audit'
      })
    }
    await logOp(tx, {
      userId,
      action: 'content.submitAudit',
      targetType: 'Content',
      targetId: contentId,
      after: { sensitiveHits: hits }
    })
    return { hits, step: evaluation.step?.step ?? null, auditorCount }
  })
}

/** 版本列表 */
export async function listVersions(contentId: string) {
  return prisma.contentVersion.findMany({
    where: { contentId },
    orderBy: { version: 'desc' },
    take: 20
  })
}

/** 获取指定版本 */
export async function getVersion(contentId: string, version: number) {
  const row = await prisma.contentVersion.findFirst({ where: { contentId, version } })
  if (!row) throw new NotFoundError('版本不存在')
  return row
}

/** 回滚到指定版本（写回当前内容并生成新版本） */
export async function rollbackVersion(contentId: string, version: number, userId: string) {
  const target = await prisma.contentVersion.findFirst({ where: { contentId, version } })
  if (!target) throw new NotFoundError('版本不存在')
  const content = await prisma.content.findFirst({ where: { id: contentId, deletedAt: null } })
  if (!content) throw new NotFoundError('内容不存在')
  if (content.status === 'PENDING') throw new StateError('审核中的内容不可回滚')

  const snapshot = JSON.parse(target.snapshot) as Record<string, unknown>
  return prisma.$transaction(async (tx) => {
    const updated = await tx.content.update({
      where: { id: contentId },
      data: {
        title: String(snapshot.title ?? content.title),
        subtitle: (snapshot.subtitle as string | null) ?? null,
        summary: (snapshot.summary as string | null) ?? null,
        coverUrl: (snapshot.coverUrl as string | null) ?? null,
        body: String(snapshot.body ?? content.body),
        bodyFormat: String(snapshot.bodyFormat ?? content.bodyFormat),
        extraFields: (snapshot.extraFields as string | null) ?? null,
        keywords: (snapshot.keywords as string | null) ?? null,
        seoTitle: (snapshot.seoTitle as string | null) ?? null,
        seoKeywords: (snapshot.seoKeywords as string | null) ?? null,
        seoDescription: (snapshot.seoDescription as string | null) ?? null,
        updatedBy: userId
      }
    })
    await rebuildMediaReferences(tx, contentId, updated.body)
    await createVersionSnapshot(tx, updated, userId)
    await logOp(tx, {
      userId,
      action: 'content.rollback',
      targetType: 'Content',
      targetId: contentId,
      after: { version }
    })
    return updated
  })
}

/** FTS5 全文检索（失败时退化为模糊匹配） */
export async function searchContents(keyword: string, limit = 20) {
  const term = keyword.replace(/["'*]/g, ' ').trim()
  if (!term) return { items: [], total: 0 }
  try {
    const rows = await prisma.$queryRaw<{ contentId: string }[]>`
      SELECT contentId FROM content_fts WHERE content_fts MATCH ${term} LIMIT ${limit}
    `
    const ids = rows.map((r) => r.contentId)
    if (ids.length === 0) return { items: [], total: 0 }
    const items = await prisma.content.findMany({
      where: { id: { in: ids }, deletedAt: null },
      select: { id: true, title: true, status: true, categoryId: true, updatedAt: true }
    })
    return { items, total: items.length }
  } catch {
    const items = await prisma.content.findMany({
      where: { deletedAt: null, title: { contains: term } },
      select: { id: true, title: true, status: true, categoryId: true, updatedAt: true },
      take: limit
    })
    return { items, total: items.length }
  }
}

/** 允许的流转关系（供 UI/测试使用） */
export function getAllowedTransitions(status: string): string[] {
  return CONTENT_STATUS_TRANSITIONS[status as ContentStatus] ?? []
}

/** 统计各状态内容数量（个人数据权限内） */
export async function countByStatus(scope: DataScope) {
  const rows = await prisma.content.groupBy({
    by: ['status'],
    where: { deletedAt: null, ...dataScopeToContentWhere(scope) },
    _count: { _all: true }
  })
  return rows.map((r) => ({ status: r.status, count: r._count._all }))
}

/** 校验内容是否存在且可发布 */
export async function getContentForPublish(contentId: string) {
  const content = await prisma.content.findFirst({
    where: { id: contentId, deletedAt: null },
    include: { category: true }
  })
  if (!content) throw new ConflictError('内容不存在')
  return content
}
