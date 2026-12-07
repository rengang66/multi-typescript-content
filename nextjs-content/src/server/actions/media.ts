'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { requirePermission } from '@/lib/rbac'
import { fail, ok } from '@/lib/errors'
import { batchIdsSchema } from '@/lib/validators/content'
import { mediaUpdateSchema } from '@/lib/validators/misc'
import * as mediaService from '@/server/services/media.service'

const idSchema = z.object({ id: z.string().min(1) })

/** 删除媒体（被引用时禁止） */
export async function deleteMediaAction(input: unknown) {
  try {
    const user = await requirePermission('media:manage')
    const data = idSchema.parse(input)
    await mediaService.deleteMedia(data.id, user.id)
    revalidatePath('/media')
    return ok({ id: data.id })
  } catch (error) {
    return fail(error)
  }
}

/** 批量删除媒体 */
export async function batchDeleteMediaAction(input: unknown) {
  try {
    const user = await requirePermission('media:manage')
    const { ids } = batchIdsSchema.parse(input)
    const count = await mediaService.batchDeleteMedia(ids, user.id)
    revalidatePath('/media')
    return ok({ count })
  } catch (error) {
    return fail(error)
  }
}

/** 更新媒体信息 */
export async function updateMediaAction(input: unknown) {
  try {
    const user = await requirePermission('media:manage')
    const data = mediaUpdateSchema.parse(input)
    await mediaService.updateMedia({ id: data.id, folder: data.folder, tags: data.tags }, user.id)
    revalidatePath('/media')
    return ok({ id: data.id })
  } catch (error) {
    return fail(error)
  }
}
