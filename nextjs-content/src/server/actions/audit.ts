'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { requirePermission } from '@/lib/rbac'
import { fail, ok } from '@/lib/errors'
import { auditActionSchema } from '@/lib/validators/misc'
import * as auditService from '@/server/services/audit.service'

/** 审核通过 */
export async function auditPassAction(input: unknown) {
  try {
    const user = await requirePermission('content:article:audit')
    const data = auditActionSchema.parse(input)
    const result = await auditService.auditContent(data.contentId, user.id, 'PASS', data.comment)
    revalidatePath('/audit')
    revalidatePath('/content')
    return ok(result)
  } catch (error) {
    return fail(error)
  }
}

/** 审核驳回 */
export async function auditRejectAction(input: unknown) {
  try {
    const user = await requirePermission('content:article:audit')
    const data = auditActionSchema.extend({ comment: z.string().min(1, '驳回必须填写原因') }).parse(input)
    const result = await auditService.auditContent(data.contentId, user.id, 'REJECT', data.comment)
    revalidatePath('/audit')
    revalidatePath('/content')
    return ok(result)
  } catch (error) {
    return fail(error)
  }
}

/** 获取我的审核队列 */
export async function getAuditQueueAction() {
  try {
    const user = await requirePermission('content:article:audit')
    const items = await auditService.getAuditQueue(user.id)
    return ok(
      items.map((item) => ({
        id: item.content.id,
        title: item.content.title,
        categoryName: item.content.category.name,
        submitAt: item.content.submitAt,
        step: item.step,
        mode: item.mode,
        roleCodes: item.roleCodes
      }))
    )
  } catch (error) {
    return fail(error)
  }
}
