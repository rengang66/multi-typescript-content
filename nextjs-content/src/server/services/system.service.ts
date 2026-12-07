import type { Workflow } from '@prisma/client'
import { prisma } from '@/lib/db'
import { ConflictError, NotFoundError } from '@/lib/errors'
import { DEFAULT_CONFIG, loadConfig, reloadConfig } from '@/lib/config'
import { logOp } from './log.service'

/** 读取全部配置（默认值 + 数据库覆盖） */
export async function getAllConfigs(): Promise<Record<string, unknown>> {
  const dbValues = await loadConfig()
  const result: Record<string, unknown> = { ...DEFAULT_CONFIG }
  for (const [key, raw] of dbValues) {
    try {
      result[key] = JSON.parse(raw)
    } catch {
      result[key] = raw
    }
  }
  return result
}

/** 批量保存配置（保存后立即刷新内存缓存） */
export async function saveConfigs(values: Record<string, unknown>, userId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    for (const [key, value] of Object.entries(values)) {
      await tx.systemConfig.upsert({
        where: { key },
        create: { key, value: JSON.stringify(value) },
        update: { value: JSON.stringify(value) }
      })
    }
    await logOp(tx, {
      userId,
      action: 'config.save',
      targetType: 'SystemConfig',
      after: { keys: Object.keys(values) }
    })
  })
  reloadConfig()
}

/** 敏感词列表 */
export async function listSensitiveWords(keyword?: string) {
  return prisma.sensitiveWord.findMany({
    where: keyword ? { word: { contains: keyword } } : {},
    orderBy: { word: 'asc' },
    take: 500
  })
}

/** 批量导入敏感词（换行/逗号分隔，重复自动忽略） */
export async function importSensitiveWords(text: string, category: string | undefined, userId: string): Promise<number> {
  const words = text
    .split(/[\n,，、\s]+/)
    .map((w) => w.trim())
    .filter(Boolean)
  const unique = [...new Set(words)]
  let imported = 0
  await prisma.$transaction(async (tx) => {
    for (const word of unique) {
      try {
        await tx.sensitiveWord.upsert({
          where: { word },
          create: { word, category: category || null, enabled: true },
          update: { enabled: true }
        })
        imported += 1
      } catch {
        // 忽略单条失败，保证批量导入继续
      }
    }
    await logOp(tx, {
      userId,
      action: 'sensitive.import',
      targetType: 'SensitiveWord',
      after: { count: imported, category: category ?? null }
    })
  })
  return imported
}

/** 删除敏感词 */
export async function deleteSensitiveWord(id: string, userId: string): Promise<void> {
  const word = await prisma.sensitiveWord.findUnique({ where: { id } })
  if (!word) throw new NotFoundError('敏感词不存在')
  await prisma.$transaction(async (tx) => {
    await tx.sensitiveWord.delete({ where: { id } })
    await logOp(tx, {
      userId,
      action: 'sensitive.delete',
      targetType: 'SensitiveWord',
      targetId: id,
      before: { word: word.word }
    })
  })
}

/** 启用/停用敏感词 */
export async function toggleSensitiveWord(id: string, enabled: boolean, userId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.sensitiveWord.update({ where: { id }, data: { enabled } })
    await logOp(tx, {
      userId,
      action: 'sensitive.toggle',
      targetType: 'SensitiveWord',
      targetId: id,
      after: { enabled }
    })
  })
}

/** 工作流列表（附带栏目名称） */
export async function listWorkflowsWithCategory(): Promise<
  (Workflow & { categoryName: string | null })[]
> {
  const workflows = await prisma.workflow.findMany({
    where: { deletedAt: null },
    orderBy: [{ categoryId: 'asc' }, { name: 'asc' }]
  })
  const categories = await prisma.category.findMany({
    where: { id: { in: workflows.map((w) => w.categoryId).filter((id): id is string => Boolean(id)) } },
    select: { id: true, name: true }
  })
  const map = new Map(categories.map((c) => [c.id, c.name]))
  return workflows.map((w) => ({ ...w, categoryName: w.categoryId ? map.get(w.categoryId) ?? null : null }))
}

/** 保存工作流 */
export async function saveWorkflow(
  input: {
    id?: string
    name: string
    categoryId?: string
    steps: { step: number; roleCodes: string[]; mode: 'ANY' | 'ALL' }[]
    timeoutHours?: number
    enabled: boolean
  },
  userId: string
): Promise<Workflow> {
  const duplicate = await prisma.workflow.findFirst({
    where: {
      categoryId: input.categoryId || null,
      deletedAt: null,
      ...(input.id ? { id: { not: input.id } } : {})
    }
  })
  if (duplicate) throw new ConflictError('该栏目已存在工作流，请先编辑或删除原流程')

  return prisma.$transaction(async (tx) => {
    const data = {
      name: input.name,
      categoryId: input.categoryId || null,
      steps: JSON.stringify(input.steps),
      timeoutHours: input.timeoutHours ?? null,
      enabled: input.enabled
    }
    const workflow = input.id
      ? await tx.workflow.update({ where: { id: input.id }, data })
      : await tx.workflow.create({ data })
    await logOp(tx, {
      userId,
      action: 'workflow.save',
      targetType: 'Workflow',
      targetId: workflow.id,
      after: data
    })
    return workflow
  })
}

/** 删除工作流（软删除） */
export async function deleteWorkflow(id: string, userId: string): Promise<void> {
  const workflow = await prisma.workflow.findFirst({ where: { id, deletedAt: null } })
  if (!workflow) throw new NotFoundError('工作流不存在')
  await prisma.$transaction(async (tx) => {
    await tx.workflow.update({ where: { id }, data: { deletedAt: new Date() } })
    await logOp(tx, {
      userId,
      action: 'workflow.delete',
      targetType: 'Workflow',
      targetId: id,
      before: { name: workflow.name }
    })
  })
}

/** 开放 API 应用列表（不返回 secret 密文） */
export async function listApiKeys() {
  return prisma.apiKey.findMany({
    select: {
      id: true,
      name: true,
      appKey: true,
      scopes: true,
      rateLimit: true,
      enabled: true,
      createdAt: true
    },
    orderBy: { createdAt: 'desc' }
  })
}
