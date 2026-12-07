import type { Prisma, PrismaClient } from '@prisma/client'

/** Service 层统一可用的数据库客户端（事务内或全局 Prisma） */
export type DbClient = PrismaClient | Prisma.TransactionClient

/** 提取对象中发生变化的字段（用于操作日志 diff） */
export function pickChanges(
  before: Record<string, unknown> | null | undefined,
  after: Record<string, unknown> | null | undefined
): { before: Record<string, unknown>; after: Record<string, unknown> } | null {
  if (!before && !after) return null
  const changedBefore: Record<string, unknown> = {}
  const changedAfter: Record<string, unknown> = {}
  const keys = new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])
  for (const key of keys) {
    const b = before?.[key]
    const a = after?.[key]
    if (JSON.stringify(b) !== JSON.stringify(a)) {
      changedBefore[key] = b ?? null
      changedAfter[key] = a ?? null
    }
  }
  if (Object.keys(changedAfter).length === 0) return null
  return { before: changedBefore, after: changedAfter }
}
