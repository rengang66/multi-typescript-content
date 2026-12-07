import type { Category, ContentModel, Prisma } from '@prisma/client'
import { Prisma as PrismaNs } from '@prisma/client'
import { prisma } from '@/lib/db'
import { ConflictError, NotFoundError, ValidationError } from '@/lib/errors'
import { parseJson, safeJsonParse } from '@/lib/json'
import { fieldDefsSchema, type FieldDef } from '@/lib/validators/model'
import { logOp } from './log.service'
import type { DbClient } from './types'

export interface CategoryTreeNode extends Category {
  children: CategoryTreeNode[]
}

/** 栏目树 */
export async function listCategoryTree(siteId?: string): Promise<CategoryTreeNode[]> {
  const rows = await prisma.category.findMany({
    where: { deletedAt: null, ...(siteId ? { siteId } : {}) },
    orderBy: [{ sort: 'asc' }, { name: 'asc' }]
  })
  const nodes = new Map<string, CategoryTreeNode>()
  for (const row of rows) nodes.set(row.id, { ...row, children: [] })
  const roots: CategoryTreeNode[] = []
  for (const row of rows) {
    const node = nodes.get(row.id) as CategoryTreeNode
    if (row.parentId && nodes.has(row.parentId)) {
      nodes.get(row.parentId)?.children.push(node)
    } else {
      roots.push(node)
    }
  }
  return roots
}

/** 栏目平铺列表 */
export async function listCategories(siteId?: string) {
  return prisma.category.findMany({
    where: { deletedAt: null, ...(siteId ? { siteId } : {}) },
    orderBy: [{ sort: 'asc' }, { name: 'asc' }],
    include: { model: { select: { id: true, name: true, label: true } } }
  })
}

/** 单个栏目 */
export async function getCategory(id: string) {
  const category = await prisma.category.findFirst({ where: { id, deletedAt: null }, include: { model: true } })
  if (!category) throw new NotFoundError('栏目不存在')
  return category
}

export interface CategoryInput {
  siteId: string
  parentId?: string
  name: string
  slug: string
  modelId?: string
  sort: number
  seoTitle?: string
  seoKeywords?: string
  seoDescription?: string
  status: 'ACTIVE' | 'DISABLED'
}

/** 新建栏目 */
export async function createCategory(input: CategoryInput, userId: string): Promise<Category> {
  if (input.parentId) {
    const parent = await prisma.category.findFirst({ where: { id: input.parentId, deletedAt: null } })
    if (!parent) throw new NotFoundError('父栏目不存在')
    if (parent.siteId !== input.siteId) throw new ValidationError('父栏目必须属于同一站点')
  }
  try {
    return await prisma.$transaction(async (tx) => {
      const category = await tx.category.create({
        data: {
          siteId: input.siteId,
          parentId: input.parentId || null,
          name: input.name,
          slug: input.slug,
          modelId: input.modelId || null,
          sort: input.sort,
          seoTitle: input.seoTitle || null,
          seoKeywords: input.seoKeywords || null,
          seoDescription: input.seoDescription || null,
          status: input.status
        }
      })
      await logOp(tx, {
        userId,
        action: 'category.create',
        targetType: 'Category',
        targetId: category.id,
        after: { name: category.name, slug: category.slug }
      })
      return category
    })
  } catch (error) {
    if (error instanceof PrismaNs.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new ConflictError('该站点下 slug 已存在')
    }
    throw error
  }
}

/** 更新栏目 */
export async function updateCategory(input: CategoryInput & { id: string }, userId: string): Promise<Category> {
  const existing = await getCategory(input.id)
  if (input.parentId) {
    if (input.parentId === input.id) throw new ValidationError('父栏目不能是自身')
    const descendants = await collectDescendantIds(input.id)
    if (descendants.includes(input.parentId)) throw new ValidationError('不能将栏目移动到自己的子孙节点下')
  }
  try {
    return await prisma.$transaction(async (tx) => {
      const category = await tx.category.update({
        where: { id: input.id },
        data: {
          parentId: input.parentId || null,
          name: input.name,
          slug: input.slug,
          modelId: input.modelId || null,
          sort: input.sort,
          seoTitle: input.seoTitle || null,
          seoKeywords: input.seoKeywords || null,
          seoDescription: input.seoDescription || null,
          status: input.status
        }
      })
      await logOp(tx, {
        userId,
        action: 'category.update',
        targetType: 'Category',
        targetId: category.id,
        before: { name: existing.name, slug: existing.slug, parentId: existing.parentId },
        after: { name: category.name, slug: category.slug, parentId: category.parentId }
      })
      return category
    })
  } catch (error) {
    if (error instanceof PrismaNs.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new ConflictError('该站点下 slug 已存在')
    }
    throw error
  }
}

/** 收集全部子孙栏目 ID */
async function collectDescendantIds(id: string, db: DbClient = prisma): Promise<string[]> {
  const result: string[] = []
  const queue = [id]
  while (queue.length > 0) {
    const current = queue.shift() as string
    const children = await db.category.findMany({
      where: { parentId: current, deletedAt: null },
      select: { id: true }
    })
    for (const child of children) {
      result.push(child.id)
      queue.push(child.id)
    }
  }
  return result
}

/** 移动栏目（父级或排序） */
export async function moveCategory(
  id: string,
  input: { parentId?: string | null; sort?: number },
  userId: string
): Promise<void> {
  const category = await getCategory(id)
  const parentId = input.parentId === undefined ? category.parentId : input.parentId
  if (parentId === id) throw new ValidationError('父栏目不能是自身')
  if (parentId) {
    const parent = await prisma.category.findFirst({ where: { id: parentId, deletedAt: null } })
    if (!parent) throw new NotFoundError('父栏目不存在')
    if (parent.siteId !== category.siteId) throw new ValidationError('父栏目必须属于同一站点')
    const descendants = await collectDescendantIds(id)
    if (descendants.includes(parentId)) throw new ValidationError('不能将栏目移动到自己的子孙节点下')
  }
  await prisma.$transaction(async (tx) => {
    await tx.category.update({
      where: { id },
      data: { parentId: parentId ?? null, sort: input.sort ?? category.sort }
    })
    await logOp(tx, {
      userId,
      action: 'category.move',
      targetType: 'Category',
      targetId: id,
      before: { parentId: category.parentId, sort: category.sort },
      after: { parentId: parentId ?? null, sort: input.sort ?? category.sort }
    })
  })
}

/** 删除栏目：禁止删除有子栏目或内容引用的栏目 */
export async function deleteCategory(id: string, userId: string): Promise<void> {
  const category = await getCategory(id)
  const [children, contents] = await Promise.all([
    prisma.category.count({ where: { parentId: id, deletedAt: null } }),
    prisma.content.count({ where: { categoryId: id, deletedAt: null } })
  ])
  if (children > 0) throw new ConflictError(`栏目有 ${children} 个子栏目，请先处理子栏目`)
  if (contents > 0) throw new ConflictError(`栏目下还有 ${contents} 篇内容，请先迁移或删除`)
  await prisma.$transaction(async (tx) => {
    await tx.category.update({ where: { id }, data: { deletedAt: new Date() } })
    await logOp(tx, {
      userId,
      action: 'category.delete',
      targetType: 'Category',
      targetId: id,
      before: { name: category.name, slug: category.slug }
    })
  })
}

/** 内容模型列表 */
export async function listModels() {
  return prisma.contentModel.findMany({
    where: { deletedAt: null },
    orderBy: { createdAt: 'asc' },
    include: { _count: { select: { contents: true } } }
  })
}

/** 单个内容模型 */
export async function getModel(id: string) {
  const model = await prisma.contentModel.findFirst({ where: { id, deletedAt: null } })
  if (!model) throw new NotFoundError('内容模型不存在')
  return model
}

/** 创建内容模型 */
export async function createModel(
  input: { name: string; label: string; fields: FieldDef[] },
  userId: string
): Promise<ContentModel> {
  return prisma.$transaction(async (tx) => {
    const model = await tx.contentModel.create({
      data: { name: input.name, label: input.label, fields: JSON.stringify(input.fields) }
    })
    await logOp(tx, {
      userId,
      action: 'model.create',
      targetType: 'ContentModel',
      targetId: model.id,
      after: { name: model.name, fields: model.fields }
    })
    return model
  })
}

/** 统计内容中使用某自定义字段的数量 */
export async function countContentsUsingField(modelId: string, key: string): Promise<number> {
  return prisma.content.count({
    where: { modelId, deletedAt: null, extraFields: { contains: `"${key}"` } }
  })
}

export interface ModelUpdateOptions {
  /** 删除有数据的字段需要二次确认 */
  confirmRemoveFields?: boolean
}

/**
 * 更新内容模型（含字段兼容性检查）
 * - 改类型：有数据则阻断
 * - 删除：有数据需二次确认，确认后清理 extraFields
 * - 新增：为存量内容写入默认值
 */
export async function updateModel(
  input: { id: string; name: string; label: string; fields: FieldDef[] },
  userId: string,
  options: ModelUpdateOptions = {}
): Promise<ContentModel> {
  const existing = await getModel(input.id)
  const beforeFields = parseJson<FieldDef[]>(existing.fields, fieldDefsSchema, [])
  const afterFields = input.fields
  const beforeMap = new Map(beforeFields.map((f) => [f.key, f]))
  const afterMap = new Map(afterFields.map((f) => [f.key, f]))

  const removedKeys = beforeFields.filter((f) => !afterMap.has(f.key)).map((f) => f.key)
  const addedFields = afterFields.filter((f) => !beforeMap.has(f.key))
  const changedTypes = afterFields.filter((f) => {
    const before = beforeMap.get(f.key)
    return before && before.type !== f.type
  })

  const blockedTypes: string[] = []
  for (const field of changedTypes) {
    const count = await countContentsUsingField(input.id, field.key)
    if (count > 0) blockedTypes.push(`${field.label}（${count} 条数据）`)
  }
  if (blockedTypes.length > 0) {
    throw new ConflictError(`以下字段已有数据，不能修改类型：${blockedTypes.join('、')}`)
  }

  const removedUsage: string[] = []
  for (const key of removedKeys) {
    const count = await countContentsUsingField(input.id, key)
    if (count > 0) removedUsage.push(`${key}（${count} 条数据）`)
  }
  if (removedUsage.length > 0 && !options.confirmRemoveFields) {
    throw new ConflictError(
      `以下字段已有数据，删除会清理存量值：${removedUsage.join('、')}。请确认后再次提交`
    )
  }

  return prisma.$transaction(async (tx) => {
    const model = await tx.contentModel.update({
      where: { id: input.id },
      data: { name: input.name, label: input.label, fields: JSON.stringify(afterFields) }
    })

    if (removedKeys.length > 0 || addedFields.some((f) => f.defaultValue !== undefined)) {
      const contents = await tx.content.findMany({
        where: { modelId: input.id, deletedAt: null },
        select: { id: true, extraFields: true }
      })
      for (const content of contents) {
        const data = safeJsonParse<Record<string, unknown>>(content.extraFields, {})
        let changed = false
        for (const key of removedKeys) {
          if (key in data) {
            delete data[key]
            changed = true
          }
        }
        for (const field of addedFields) {
          if (field.defaultValue !== undefined && !(field.key in data)) {
            data[field.key] = field.defaultValue
            changed = true
          }
        }
        if (changed) {
          await tx.content.update({
            where: { id: content.id },
            data: { extraFields: JSON.stringify(data) }
          })
        }
      }
    }

    await logOp(tx, {
      userId,
      action: 'model.update',
      targetType: 'ContentModel',
      targetId: model.id,
      before: { label: existing.label, fields: beforeFields },
      after: { label: model.label, fields: afterFields }
    })
    return model
  })
}

/** 删除内容模型（无内容时） */
export async function deleteModel(id: string, userId: string): Promise<void> {
  const model = await getModel(id)
  const contentCount = await prisma.content.count({ where: { modelId: id, deletedAt: null } })
  if (contentCount > 0) throw new ConflictError(`模型下还有 ${contentCount} 篇内容，无法删除`)
  await prisma.$transaction(async (tx) => {
    await tx.contentModel.update({ where: { id }, data: { deletedAt: new Date() } })
    await logOp(tx, {
      userId,
      action: 'model.delete',
      targetType: 'ContentModel',
      targetId: id,
      before: { name: model.name, label: model.label }
    })
  })
}

/** 模型使用量统计（供页面展示） */
export async function countModelContents(modelId: string): Promise<number> {
  return prisma.content.count({ where: { modelId, deletedAt: null } })
}

/** Prisma 类型占位导出 */
export type CategoryWhere = Prisma.CategoryWhereInput
