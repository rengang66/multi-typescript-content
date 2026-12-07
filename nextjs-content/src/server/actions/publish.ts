'use server'

import { revalidatePath } from 'next/cache'
import { requirePermission } from '@/lib/rbac'
import { fail, ok } from '@/lib/errors'
import { offlineActionSchema, publishActionSchema } from '@/lib/validators/misc'
import * as publishService from '@/server/services/publish.service'

/** 立即发布 */
export async function publishNowAction(input: unknown) {
  try {
    const user = await requirePermission('content:article:publish')
    const data = publishActionSchema.parse(input)
    const result = await publishService.publishNow(data.contentId, user.id, data.channels)
    revalidatePath('/content')
    return ok(result)
  } catch (error) {
    return fail(error)
  }
}

/** 设置定时发布 */
export async function schedulePublishAction(input: unknown) {
  try {
    const user = await requirePermission('content:article:publish')
    const data = publishActionSchema.parse(input)
    if (!data.publishAt) return { ok: false as const, error: '请选择发布时间', code: 'VALIDATION_ERROR' }
    await publishService.schedulePublish(data.contentId, data.publishAt, user.id)
    revalidatePath('/content')
    return ok({ contentId: data.contentId, publishAt: data.publishAt })
  } catch (error) {
    return fail(error)
  }
}

/** 下线 */
export async function offlineAction(input: unknown) {
  try {
    const user = await requirePermission('content:article:publish')
    const data = offlineActionSchema.parse(input)
    const result = await publishService.offline(data.contentId, user.id)
    revalidatePath('/content')
    return ok(result)
  } catch (error) {
    return fail(error)
  }
}

/** 重试失败渠道 */
export async function retryFailedAction(input: unknown) {
  try {
    const user = await requirePermission('content:article:publish')
    const data = offlineActionSchema.parse(input)
    const result = await publishService.retryFailed(data.contentId, user.id)
    revalidatePath('/content')
    return ok(result)
  } catch (error) {
    return fail(error)
  }
}
