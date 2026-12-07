import { z } from 'zod'
import { fieldDefsSchema } from './model'

/** 新建栏目 */
export const categoryCreateSchema = z.object({
  siteId: z.string().min(1, '缺少站点'),
  parentId: z.string().optional(),
  name: z.string().min(1, '栏目名称不能为空').max(50),
  slug: z
    .string()
    .min(1, 'slug 不能为空')
    .max(50)
    .regex(/^[a-z0-9-]+$/, 'slug 仅支持小写字母、数字与短横线'),
  modelId: z.string().optional(),
  sort: z.coerce.number().int().default(0),
  seoTitle: z.string().max(200).optional(),
  seoKeywords: z.string().max(200).optional(),
  seoDescription: z.string().max(500).optional(),
  status: z.enum(['ACTIVE', 'DISABLED']).default('ACTIVE')
})

/** 更新栏目 */
export const categoryUpdateSchema = categoryCreateSchema.extend({ id: z.string().min(1) })

/** 移动栏目（改变父级） */
export const categoryMoveSchema = z.object({
  id: z.string().min(1),
  parentId: z.string().nullable().optional(),
  sort: z.coerce.number().int().optional()
})

/** 删除栏目 */
export const categoryDeleteSchema = z.object({ id: z.string().min(1) })

/** 内容模型 */
export const modelCreateSchema = z.object({
  name: z
    .string()
    .min(1)
    .max(50)
    .regex(/^[a-z][a-z0-9_]*$/, '模型标识仅支持小写字母、数字与下划线'),
  label: z.string().min(1, '模型名称不能为空').max(50),
  fields: fieldDefsSchema
})

export const modelUpdateSchema = modelCreateSchema.extend({ id: z.string().min(1) })
export const modelDeleteSchema = z.object({ id: z.string().min(1) })
