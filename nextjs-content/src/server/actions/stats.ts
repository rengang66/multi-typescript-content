'use server'

import { requirePermission } from '@/lib/rbac'
import { fail, ok } from '@/lib/errors'
import { buildDataScope } from '@/lib/rbac'
import * as statsService from '@/server/services/stats.service'

/** 导出统计 Excel（base64） */
export async function exportStatsAction() {
  try {
    const user = await requirePermission('stats:view')
    const scope = await buildDataScope(user.id)
    const file = await statsService.exportStatsExcel(scope)
    return ok(file)
  } catch (error) {
    return fail(error)
  }
}
