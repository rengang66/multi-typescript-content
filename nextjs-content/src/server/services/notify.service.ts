import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'
import type { DbClient } from './types'

export interface NotifyInput {
  userId: string
  title: string
  body: string
  type: 'AUDIT' | 'PUBLISH' | 'SYSTEM'
  link?: string
}

/** 写一条站内信（可在事务内调用） */
export async function notify(db: DbClient, input: NotifyInput): Promise<void> {
  await db.notification.create({
    data: {
      userId: input.userId,
      title: input.title,
      body: input.body,
      type: input.type,
      link: input.link ?? null
    }
  })
}

/** 批量发送站内信 */
export async function notifyMany(db: DbClient, userIds: string[], input: Omit<NotifyInput, 'userId'>): Promise<void> {
  const unique = [...new Set(userIds)].filter(Boolean)
  if (unique.length === 0) return
  await db.notification.createMany({
    data: unique.map((userId) => ({
      userId,
      title: input.title,
      body: input.body,
      type: input.type,
      link: input.link ?? null
    }))
  })
}

/** 当前用户未读通知数 */
export async function unreadCount(userId: string): Promise<number> {
  return prisma.notification.count({ where: { userId, read: false } })
}

export interface NotificationQuery {
  page: number
  pageSize: number
  unreadOnly?: boolean
}

/** 分页查询我的通知 */
export async function listNotifications(userId: string, query: NotificationQuery) {
  const where: Prisma.NotificationWhereInput = { userId }
  if (query.unreadOnly) where.read = false
  const skip = (query.page - 1) * query.pageSize
  const [items, total] = await Promise.all([
    prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take: query.pageSize }),
    prisma.notification.count({ where })
  ])
  return { items, total, page: query.page, pageSize: query.pageSize }
}

/** 标记单条已读 */
export async function markRead(userId: string, id: string): Promise<void> {
  await prisma.notification.updateMany({ where: { id, userId }, data: { read: true } })
}

/** 全部标记已读 */
export async function markAllRead(userId: string): Promise<void> {
  await prisma.notification.updateMany({ where: { userId, read: false }, data: { read: true } })
}
