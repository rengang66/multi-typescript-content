'use server'

import { revalidatePath } from 'next/cache'
import { requirePermission } from '@/lib/rbac'
import { fail, ok } from '@/lib/errors'
import {
  recommendItemsSchema,
  recommendRemoveSchema,
  recommendSlotSchema,
  recommendSortSchema
} from '@/lib/validators/misc'
import * as recommendService from '@/server/services/recommend.service'

/** 保存推荐位 */
export async function saveSlotAction(input: unknown) {
  try {
    const user = await requirePermission('recommend:manage')
    const data = recommendSlotSchema.parse(input)
    const slot = await recommendService.saveSlot(data, user.id)
    revalidatePath('/recommend')
    return ok({ id: slot.id })
  } catch (error) {
    return fail(error)
  }
}

/** 添加推荐内容 */
export async function addRecommendItemsAction(input: unknown) {
  try {
    const user = await requirePermission('recommend:manage')
    const data = recommendItemsSchema.parse(input)
    const count = await recommendService.addItems(data, user.id)
    revalidatePath('/recommend')
    return ok({ count })
  } catch (error) {
    return fail(error)
  }
}

/** 保存推荐排序 */
export async function sortRecommendItemsAction(input: unknown) {
  try {
    const user = await requirePermission('recommend:manage')
    const data = recommendSortSchema.parse(input)
    await recommendService.sortItems(data.slotId, data.itemIds, user.id)
    revalidatePath('/recommend')
    return ok({ slotId: data.slotId })
  } catch (error) {
    return fail(error)
  }
}

/** 移除推荐条目 */
export async function removeRecommendItemAction(input: unknown) {
  try {
    const user = await requirePermission('recommend:manage')
    const data = recommendRemoveSchema.parse(input)
    await recommendService.removeItem(data.itemId, user.id)
    revalidatePath('/recommend')
    return ok({ itemId: data.itemId })
  } catch (error) {
    return fail(error)
  }
}
