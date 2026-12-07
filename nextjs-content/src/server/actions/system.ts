'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { requirePermission } from '@/lib/rbac'
import { fail, ok } from '@/lib/errors'
import {
  configSaveSchema,
  sensitiveDeleteSchema,
  sensitiveImportSchema,
  workflowSaveSchema
} from '@/lib/validators/misc'
import * as systemService from '@/server/services/system.service'

/** 保存系统配置 */
export async function saveConfigAction(input: unknown) {
  try {
    const user = await requirePermission('system:config:manage')
    const data = configSaveSchema.parse(input)
    await systemService.saveConfigs(data.values, user.id)
    revalidatePath('/system/config')
    return ok({ keys: Object.keys(data.values) })
  } catch (error) {
    return fail(error)
  }
}

/** 导入敏感词 */
export async function importSensitiveWordsAction(input: unknown) {
  try {
    const user = await requirePermission('system:sensitive:manage')
    const data = sensitiveImportSchema.parse(input)
    const count = await systemService.importSensitiveWords(data.words, data.category, user.id)
    revalidatePath('/system/sensitive-words')
    return ok({ count })
  } catch (error) {
    return fail(error)
  }
}

/** 删除敏感词 */
export async function deleteSensitiveWordAction(input: unknown) {
  try {
    const user = await requirePermission('system:sensitive:manage')
    const data = sensitiveDeleteSchema.parse(input)
    await systemService.deleteSensitiveWord(data.id, user.id)
    revalidatePath('/system/sensitive-words')
    return ok({ id: data.id })
  } catch (error) {
    return fail(error)
  }
}

/** 启用/停用敏感词 */
export async function toggleSensitiveWordAction(input: unknown) {
  try {
    const user = await requirePermission('system:sensitive:manage')
    const data = z.object({ id: z.string().min(1), enabled: z.boolean() }).parse(input)
    await systemService.toggleSensitiveWord(data.id, data.enabled, user.id)
    revalidatePath('/system/sensitive-words')
    return ok({ id: data.id })
  } catch (error) {
    return fail(error)
  }
}

/** 保存工作流 */
export async function saveWorkflowAction(input: unknown) {
  try {
    const user = await requirePermission('system:workflow:manage')
    const data = workflowSaveSchema.parse(input)
    const workflow = await systemService.saveWorkflow(data, user.id)
    revalidatePath('/system/workflow')
    return ok({ id: workflow.id })
  } catch (error) {
    return fail(error)
  }
}

/** 删除工作流 */
export async function deleteWorkflowAction(input: unknown) {
  try {
    const user = await requirePermission('system:workflow:manage')
    const data = z.object({ id: z.string().min(1) }).parse(input)
    await systemService.deleteWorkflow(data.id, user.id)
    revalidatePath('/system/workflow')
    return ok({ id: data.id })
  } catch (error) {
    return fail(error)
  }
}
