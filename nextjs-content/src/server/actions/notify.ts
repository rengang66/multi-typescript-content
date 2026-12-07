'use server'

import { revalidatePath } from 'next/cache'
import { requireLogin } from '@/lib/rbac'
import { fail, ok } from '@/lib/errors'
import { notifyReadSchema } from '@/lib/validators/misc'
import * as notifyService from '@/server/services/notify.service'

/** 标记单条通知已读 */
export async function markNotificationReadAction(input: unknown) {
  try {
    const user = await requireLogin()
    const data = notifyReadSchema.parse(input)
    await notifyService.markRead(user.id, data.id)
    revalidatePath('/')
    return ok({ id: data.id })
  } catch (error) {
    return fail(error)
  }
}

/** 全部标记已读 */
export async function markAllNotificationsReadAction() {
  try {
    const user = await requireLogin()
    await notifyService.markAllRead(user.id)
    revalidatePath('/')
    return ok({ done: true })
  } catch (error) {
    return fail(error)
  }
}
