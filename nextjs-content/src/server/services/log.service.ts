import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'
import { pickChanges, type DbClient } from './types'

export interface LogOpInput {
  userId?: string | null
  username?: string | null
  action: string
  targetType: string
  targetId?: string | null
  before?: Record<string, unknown> | null
  after?: Record<string, unknown> | null
  ip?: string | null
  userAgent?: string | null
}

/**
 * 写操作审计日志（在事务内调用，detail 存变更 diff）
 */
export async function logOp(db: DbClient, input: LogOpInput): Promise<void> {
  const changes = pickChanges(input.before, input.after)
  await db.operationLog.create({
    data: {
      userId: input.userId ?? null,
      username: input.username ?? null,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId ?? null,
      detail: changes ? JSON.stringify(changes) : null,
      ip: input.ip ?? null,
      userAgent: input.userAgent ?? null
    }
  })
}

export interface LogQuery {
  page: number
  pageSize: number
  action?: string
  targetType?: string
  username?: string
}

/** 分页查询操作日志 */
export async function listLogs(query: LogQuery) {
  const where: Prisma.OperationLogWhereInput = {}
  if (query.action) where.action = { contains: query.action }
  if (query.targetType) where.targetType = query.targetType
  if (query.username) where.username = { contains: query.username }
  const skip = (query.page - 1) * query.pageSize
  const [items, total] = await Promise.all([
    prisma.operationLog.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take: query.pageSize }),
    prisma.operationLog.count({ where })
  ])
  return { items, total, page: query.page, pageSize: query.pageSize }
}

/** 清理超过保留天数的日志（worker 每日调用） */
export async function cleanupLogs(retentionDays: number): Promise<number> {
  const deadline = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000)
  const result = await prisma.operationLog.deleteMany({ where: { createdAt: { lt: deadline } } })
  return result.count
}
