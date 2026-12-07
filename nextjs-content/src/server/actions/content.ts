'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { requirePermission } from '@/lib/rbac'
import { fail, ok } from '@/lib/errors'
import {
  batchIdsSchema,
  batchMoveSchema,
  contentCreateSchema,
  contentUpdateSchema,
  draftSaveSchema,
  rollbackSchema,
  submitAuditSchema
} from '@/lib/validators/content'
import * as contentService from '@/server/services/content.service'

const idSchema = z.object({ id: z.string().min(1) })

/** 新建内容 */
export async function createContentAction(input: unknown) {
  try {
    const user = await requirePermission('content:article:create')
    const data = contentCreateSchema.parse(input)
    const created = await contentService.createContent(data, user.id)
    revalidatePath('/content')
    return ok({ id: created.id })
  } catch (error) {
    return fail(error)
  }
}

/** 更新内容 */
export async function updateContentAction(input: unknown) {
  try {
    const user = await requirePermission('content:article:update')
    const data = contentUpdateSchema.parse(input)
    await contentService.updateContent(data, user.id)
    revalidatePath('/content')
    revalidatePath(`/content/${data.id}/edit`)
    return ok({ id: data.id })
  } catch (error) {
    return fail(error)
  }
}

/** 草稿自动保存 */
export async function saveDraftAction(input: unknown) {
  try {
    const user = await requirePermission('content:article:create')
    const data = draftSaveSchema.parse(input)
    const result = await contentService.saveDraft(data, user.id)
    return ok(result)
  } catch (error) {
    return fail(error)
  }
}

/** 删除内容 */
export async function deleteContentAction(input: unknown) {
  try {
    const user = await requirePermission('content:article:delete')
    const { id } = idSchema.parse(input)
    await contentService.deleteContent(id, user.id)
    revalidatePath('/content')
    return ok({ id })
  } catch (error) {
    return fail(error)
  }
}

/** 批量删除 */
export async function batchDeleteAction(input: unknown) {
  try {
    const user = await requirePermission('content:article:delete')
    const { ids } = batchIdsSchema.parse(input)
    const count = await contentService.batchDelete(ids, user.id)
    revalidatePath('/content')
    return ok({ count })
  } catch (error) {
    return fail(error)
  }
}

/** 批量移动栏目 */
export async function batchMoveAction(input: unknown) {
  try {
    const user = await requirePermission('content:article:update')
    const { ids, categoryId } = batchMoveSchema.parse(input)
    const count = await contentService.batchMove(ids, categoryId, user.id)
    revalidatePath('/content')
    return ok({ count })
  } catch (error) {
    return fail(error)
  }
}

/** 复制内容 */
export async function copyContentAction(input: unknown) {
  try {
    const user = await requirePermission('content:article:create')
    const { id } = submitAuditSchema.parse(input)
    const created = await contentService.copyContent(id, user.id)
    revalidatePath('/content')
    return ok({ id: created.id })
  } catch (error) {
    return fail(error)
  }
}

/** 提交审核 */
export async function submitForAuditAction(input: unknown) {
  try {
    const user = await requirePermission('content:article:create')
    const { id } = submitAuditSchema.parse(input)
    const result = await contentService.submitForAudit(id, user.id)
    revalidatePath('/content')
    revalidatePath('/audit')
    return ok(result)
  } catch (error) {
    return fail(error)
  }
}

/** 回滚版本 */
export async function rollbackVersionAction(input: unknown) {
  try {
    const user = await requirePermission('content:article:update')
    const data = rollbackSchema.parse(input)
    await contentService.rollbackVersion(data.contentId, data.version, user.id)
    revalidatePath(`/content/${data.contentId}/versions`)
    revalidatePath(`/content/${data.contentId}/edit`)
    return ok({ version: data.version })
  } catch (error) {
    return fail(error)
  }
}

/** 导出内容（JSON 字符串，前端生成下载文件） */
export async function exportContentsAction() {
  try {
    await requirePermission('content:article:view')
    const all = await contentService.listContents({ page: 1, pageSize: 100 }, {
      isAdmin: true,
      siteIds: [],
      categoryIds: null
    })
    return ok({ json: JSON.stringify(all.items, null, 2), count: all.items.length })
  } catch (error) {
    return fail(error)
  }
}

/** 导入内容（JSON 数组，逐条创建） */
export async function importContentsAction(input: unknown) {
  try {
    const user = await requirePermission('content:article:create')
    const payload = input as { json?: unknown }
    const text = typeof payload?.json === 'string' ? payload.json : ''
    const rows = JSON.parse(text) as unknown[]
    if (!Array.isArray(rows)) throw new Error('导入内容必须是 JSON 数组')
    let created = 0
    for (const row of rows.slice(0, 200)) {
      const data = contentCreateSchema.parse(row)
      await contentService.createContent(data, user.id)
      created += 1
    }
    revalidatePath('/content')
    return ok({ created })
  } catch (error) {
    return fail(error)
  }
}
