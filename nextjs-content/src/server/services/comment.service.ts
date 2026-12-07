import type { Comment, Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'
import { NotFoundError, StateError } from '@/lib/errors'
import { logOp } from './log.service'

/** 前台提交评论（默认待审核） */
export async function submitComment(input: {
  contentId: string
  nickname: string
  email?: string
  body: string
  parentId?: string
}): Promise<Comment> {
  const content = await prisma.content.findFirst({
    where: { id: input.contentId, status: 'PUBLISHED', deletedAt: null }
  })
  if (!content) throw new NotFoundError('内容不存在或未发布')
  if (input.parentId) {
    const parent = await prisma.comment.findFirst({ where: { id: input.parentId, contentId: input.contentId } })
    if (!parent) throw new NotFoundError('父评论不存在')
  }
  return prisma.comment.create({
    data: {
      contentId: input.contentId,
      nickname: input.nickname,
      email: input.email || null,
      body: input.body,
      status: 'PENDING',
      parentId: input.parentId ?? null
    }
  })
}

export interface CommentListQuery {
  page: number
  pageSize: number
  status?: 'PENDING' | 'APPROVED' | 'REJECTED'
  keyword?: string
}

/** 后台评论列表 */
export async function listComments(query: CommentListQuery) {
  const where: Prisma.CommentWhereInput = { deletedAt: null }
  if (query.status) where.status = query.status
  if (query.keyword) {
    where.OR = [
      { body: { contains: query.keyword } },
      { nickname: { contains: query.keyword } },
      { content: { title: { contains: query.keyword } } }
    ]
  }
  const [items, total] = await Promise.all([
    prisma.comment.findMany({
      where,
      include: { content: { select: { id: true, title: true } } },
      orderBy: { createdAt: 'desc' },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize
    }),
    prisma.comment.count({ where })
  ])
  return { items, total, page: query.page, pageSize: query.pageSize }
}

/** 审核评论 */
export async function moderateComment(
  id: string,
  status: 'PENDING' | 'APPROVED' | 'REJECTED',
  userId: string
): Promise<void> {
  const comment = await prisma.comment.findFirst({ where: { id, deletedAt: null } })
  if (!comment) throw new NotFoundError('评论不存在')
  await prisma.$transaction(async (tx) => {
    await tx.comment.update({ where: { id }, data: { status } })
    await logOp(tx, {
      userId,
      action: 'comment.moderate',
      targetType: 'Comment',
      targetId: id,
      before: { status: comment.status },
      after: { status }
    })
  })
}

/** 后台回复评论（直接通过审核） */
export async function replyComment(
  input: { contentId: string; parentId: string; body: string },
  userId: string
): Promise<Comment> {
  const parent = await prisma.comment.findFirst({ where: { id: input.parentId, deletedAt: null } })
  if (!parent) throw new NotFoundError('父评论不存在')
  if (parent.contentId !== input.contentId) throw new StateError('父评论与内容不匹配')
  return prisma.$transaction(async (tx) => {
    const reply = await tx.comment.create({
      data: {
        contentId: input.contentId,
        nickname: '管理员',
        body: input.body,
        status: 'APPROVED',
        parentId: input.parentId
      }
    })
    await logOp(tx, {
      userId,
      action: 'comment.reply',
      targetType: 'Comment',
      targetId: reply.id,
      after: { parentId: input.parentId }
    })
    return reply
  })
}

/** 软删除评论 */
export async function deleteComment(id: string, userId: string): Promise<void> {
  const comment = await prisma.comment.findFirst({ where: { id, deletedAt: null } })
  if (!comment) throw new NotFoundError('评论不存在')
  await prisma.$transaction(async (tx) => {
    await tx.comment.update({ where: { id }, data: { deletedAt: new Date() } })
    await logOp(tx, {
      userId,
      action: 'comment.delete',
      targetType: 'Comment',
      targetId: id,
      before: { body: comment.body.slice(0, 100) }
    })
  })
}
