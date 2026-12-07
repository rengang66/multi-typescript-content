import type { RecommendSlot } from '@prisma/client'
import { prisma } from '@/lib/db'
import { ConflictError, NotFoundError } from '@/lib/errors'
import { Prisma as PrismaNs } from '@prisma/client'
import { logOp } from './log.service'

/** 推荐位列表（含条目数） */
export async function listSlots(siteId?: string) {
  return prisma.recommendSlot.findMany({
    where: siteId ? { siteId } : {},
    orderBy: { code: 'asc' },
    include: { _count: { select: { items: true } } }
  })
}

/** 保存推荐位（新建或更新） */
export async function saveSlot(
  input: { id?: string; code: string; name: string; siteId: string },
  userId: string
): Promise<RecommendSlot> {
  try {
    return await prisma.$transaction(async (tx) => {
      const slot = input.id
        ? await tx.recommendSlot.update({
            where: { id: input.id },
            data: { code: input.code, name: input.name, siteId: input.siteId }
          })
        : await tx.recommendSlot.create({
            data: { code: input.code, name: input.name, siteId: input.siteId }
          })
      await logOp(tx, {
        userId,
        action: 'recommend.saveSlot',
        targetType: 'RecommendSlot',
        targetId: slot.id,
        after: { code: slot.code, name: slot.name }
      })
      return slot
    })
  } catch (error) {
    if (error instanceof PrismaNs.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new ConflictError('推荐位编码已存在')
    }
    throw error
  }
}

/** 推荐位条目（含内容信息） */
export async function listSlotItems(slotId: string) {
  const items = await prisma.recommendItem.findMany({
    where: { slotId },
    orderBy: [{ sort: 'asc' }, { id: 'asc' }]
  })
  const contents = await prisma.content.findMany({
    where: { id: { in: items.map((i) => i.contentId) } },
    select: { id: true, title: true, status: true, coverUrl: true, summary: true }
  })
  const contentMap = new Map(contents.map((c) => [c.id, c]))
  return items.map((item) => ({ ...item, content: contentMap.get(item.contentId) ?? null }))
}

/** 添加内容到推荐位 */
export async function addItems(
  input: { slotId: string; contentIds: string[]; startAt?: Date; endAt?: Date },
  userId: string
): Promise<number> {
  const slot = await prisma.recommendSlot.findUnique({ where: { id: input.slotId } })
  if (!slot) throw new NotFoundError('推荐位不存在')
  const existing = await prisma.recommendItem.findMany({
    where: { slotId: input.slotId },
    select: { contentId: true, sort: true }
  })
  const existingIds = new Set(existing.map((i) => i.contentId))
  const maxSort = existing.reduce((max, i) => Math.max(max, i.sort), 0)
  const toAdd = [...new Set(input.contentIds)].filter((id) => !existingIds.has(id))
  if (toAdd.length === 0) return 0

  return prisma.$transaction(async (tx) => {
    await tx.recommendItem.createMany({
      data: toAdd.map((contentId, index) => ({
        slotId: input.slotId,
        contentId,
        sort: maxSort + index + 1,
        startAt: input.startAt ?? null,
        endAt: input.endAt ?? null
      }))
    })
    await logOp(tx, {
      userId,
      action: 'recommend.addItems',
      targetType: 'RecommendSlot',
      targetId: input.slotId,
      after: { contentIds: toAdd }
    })
    return toAdd.length
  })
}

/** 保存推荐位排序 */
export async function sortItems(slotId: string, itemIds: string[], userId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    for (let index = 0; index < itemIds.length; index += 1) {
      await tx.recommendItem.updateMany({
        where: { id: itemIds[index], slotId },
        data: { sort: index + 1 }
      })
    }
    await logOp(tx, { userId, action: 'recommend.sortItems', targetType: 'RecommendSlot', targetId: slotId })
  })
}

/** 移除推荐位条目 */
export async function removeItem(itemId: string, userId: string): Promise<void> {
  const item = await prisma.recommendItem.findUnique({ where: { id: itemId } })
  if (!item) throw new NotFoundError('推荐条目不存在')
  await prisma.$transaction(async (tx) => {
    await tx.recommendItem.delete({ where: { id: itemId } })
    await logOp(tx, {
      userId,
      action: 'recommend.removeItem',
      targetType: 'RecommendSlot',
      targetId: item.slotId,
      before: { contentId: item.contentId }
    })
  })
}

/** 按编码取推荐位内容（过滤生效时间与发布状态，按 sort 输出） */
export async function getSlotContents(code: string) {
  const slot = await prisma.recommendSlot.findUnique({ where: { code } })
  if (!slot) throw new NotFoundError('推荐位不存在')
  const now = new Date()
  const items = await prisma.recommendItem.findMany({
    where: {
      slotId: slot.id,
      AND: [
        { OR: [{ startAt: null }, { startAt: { lte: now } }] },
        { OR: [{ endAt: null }, { endAt: { gte: now } }] }
      ]
    },
    orderBy: [{ sort: 'asc' }, { id: 'asc' }]
  })
  const contents = await prisma.content.findMany({
    where: { id: { in: items.map((i) => i.contentId) }, status: 'PUBLISHED', deletedAt: null },
    select: {
      id: true,
      title: true,
      summary: true,
      coverUrl: true,
      publishedAt: true,
      categoryId: true
    }
  })
  const map = new Map(contents.map((c) => [c.id, c]))
  return {
    slot: { id: slot.id, code: slot.code, name: slot.name },
    items: items
      .map((item) => map.get(item.contentId))
      .filter((c): c is NonNullable<typeof c> => Boolean(c))
  }
}
