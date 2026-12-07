'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { requirePermission } from '@/lib/rbac'
import { fail, ok } from '@/lib/errors'
import { commentModerateSchema, commentReplySchema } from '@/lib/validators/misc'
import * as commentService from '@/server/services/comment.service'

const idSchema = z.object({ id: z.string().min(1) })

/** 通过评论 */
export async function approveCommentAction(input: unknown) {
  try {
    const user = await requirePermission('comment:manage')
    const { id } = idSchema.parse(input)
    await commentService.moderateComment(id, 'APPROVED', user.id)
    revalidatePath('/comment')
    return ok({ id })
  } catch (error) {
    return fail(error)
  }
}

/** 驳回评论 */
export async function rejectCommentAction(input: unknown) {
  try {
    const user = await requirePermission('comment:manage')
    const { id } = idSchema.parse(input)
    await commentService.moderateComment(id, 'REJECTED', user.id)
    revalidatePath('/comment')
    return ok({ id })
  } catch (error) {
    return fail(error)
  }
}

/** 删除评论（软删除） */
export async function deleteCommentAction(input: unknown) {
  try {
    const user = await requirePermission('comment:manage')
    const { id } = idSchema.parse(input)
    await commentService.deleteComment(id, user.id)
    revalidatePath('/comment')
    return ok({ id })
  } catch (error) {
    return fail(error)
  }
}

/** 回复评论 */
export async function replyCommentAction(input: unknown) {
  try {
    const user = await requirePermission('comment:manage')
    const data = commentReplySchema.parse(input)
    const reply = await commentService.replyComment(data, user.id)
    revalidatePath('/comment')
    return ok({ id: reply.id })
  } catch (error) {
    return fail(error)
  }
}

/** 审核状态统一入口（供页面复用） */
export async function moderateCommentAction(input: unknown) {
  try {
    const user = await requirePermission('comment:manage')
    const data = commentModerateSchema.parse(input)
    await commentService.moderateComment(data.id, data.status, user.id)
    revalidatePath('/comment')
    return ok({ id: data.id, status: data.status })
  } catch (error) {
    return fail(error)
  }
}
