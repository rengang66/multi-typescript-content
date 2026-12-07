'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { requirePermission } from '@/lib/rbac'
import { fail, ok } from '@/lib/errors'
import {
  categoryCreateSchema,
  categoryDeleteSchema,
  categoryMoveSchema,
  categoryUpdateSchema,
  modelCreateSchema,
  modelDeleteSchema,
  modelUpdateSchema
} from '@/lib/validators/category'
import * as categoryService from '@/server/services/category.service'

/** 新建栏目 */
export async function createCategoryAction(input: unknown) {
  try {
    const user = await requirePermission('category:manage')
    const data = categoryCreateSchema.parse(input)
    const category = await categoryService.createCategory(data, user.id)
    revalidatePath('/category')
    return ok({ id: category.id })
  } catch (error) {
    return fail(error)
  }
}

/** 更新栏目 */
export async function updateCategoryAction(input: unknown) {
  try {
    const user = await requirePermission('category:manage')
    const data = categoryUpdateSchema.parse(input)
    await categoryService.updateCategory(data, user.id)
    revalidatePath('/category')
    return ok({ id: data.id })
  } catch (error) {
    return fail(error)
  }
}

/** 移动栏目 */
export async function moveCategoryAction(input: unknown) {
  try {
    const user = await requirePermission('category:manage')
    const data = categoryMoveSchema.parse(input)
    await categoryService.moveCategory(data.id, { parentId: data.parentId, sort: data.sort }, user.id)
    revalidatePath('/category')
    return ok({ id: data.id })
  } catch (error) {
    return fail(error)
  }
}

/** 删除栏目 */
export async function deleteCategoryAction(input: unknown) {
  try {
    const user = await requirePermission('category:manage')
    const data = categoryDeleteSchema.parse(input)
    await categoryService.deleteCategory(data.id, user.id)
    revalidatePath('/category')
    return ok({ id: data.id })
  } catch (error) {
    return fail(error)
  }
}

/** 新建内容模型 */
export async function createModelAction(input: unknown) {
  try {
    const user = await requirePermission('model:manage')
    const data = modelCreateSchema.parse(input)
    const model = await categoryService.createModel(data, user.id)
    revalidatePath('/system/models')
    return ok({ id: model.id })
  } catch (error) {
    return fail(error)
  }
}

/** 更新内容模型（支持确认删除有数据字段） */
export async function updateModelAction(input: unknown) {
  try {
    const user = await requirePermission('model:manage')
    const confirmSchema = z.object({ confirmRemoveFields: z.boolean().optional() })
    const confirm = confirmSchema.parse(input ?? {})
    const data = modelUpdateSchema.parse(input)
    await categoryService.updateModel(data, user.id, { confirmRemoveFields: confirm.confirmRemoveFields })
    revalidatePath('/system/models')
    return ok({ id: data.id })
  } catch (error) {
    return fail(error)
  }
}

/** 删除内容模型 */
export async function deleteModelAction(input: unknown) {
  try {
    const user = await requirePermission('model:manage')
    const data = modelDeleteSchema.parse(input)
    await categoryService.deleteModel(data.id, user.id)
    revalidatePath('/system/models')
    return ok({ id: data.id })
  } catch (error) {
    return fail(error)
  }
}
