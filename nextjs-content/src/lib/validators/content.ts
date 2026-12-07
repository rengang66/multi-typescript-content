import { z } from 'zod'
import { CONTENT_STATUSES } from './enums'
import { buildModelSchema, type FieldDef } from './model'

/** 空字符串视为未填写 */
const emptyToUndefined = (v: unknown) => (v === '' || v === null ? undefined : v)

/** 可选字符串（空串归一为 undefined） */
const optionalString = (max: number) =>
  z.preprocess(emptyToUndefined, z.string().max(max).optional())

/** 可选日期（空串归一为 undefined） */
const optionalDate = z.preprocess(emptyToUndefined, z.coerce.date().optional())

/** 内容基础校验（前后端共用） */
export const contentBaseSchema = z.object({
  title: z.string().min(1, '标题不能为空').max(200, '标题最长 200 字'),
  subtitle: optionalString(200),
  summary: optionalString(500),
  coverUrl: optionalString(500),
  body: z.string().min(1, '正文不能为空'),
  bodyFormat: z.enum(['HTML', 'MARKDOWN']).default('HTML'),
  categoryId: z.string().min(1, '请选择栏目'),
  tags: z.array(z.string().max(30)).max(20).default([]),
  extraFields: z.record(z.unknown()).optional(),
  author: optionalString(50),
  source: optionalString(100),
  isOriginal: z.boolean().default(true),
  keywords: optionalString(200),
  seoTitle: optionalString(200),
  seoKeywords: optionalString(200),
  seoDescription: optionalString(500),
  urlAlias: optionalString(200),
  weight: z.coerce.number().int().default(0),
  isTop: z.boolean().default(false),
  isRecommend: z.boolean().default(false),
  publishAt: optionalDate,
  offlineAt: optionalDate
})

export type ContentInput = z.infer<typeof contentBaseSchema>

/** 新建内容 */
export const contentCreateSchema = contentBaseSchema

/** 更新内容 */
export const contentUpdateSchema = contentBaseSchema.extend({ id: z.string().min(1) })

/** 草稿自动保存（允许字段缺省） */
export const draftSaveSchema = contentBaseSchema.partial().extend({
  id: z.string().optional(),
  title: z.string().min(1).max(200).optional()
})

/** 列表筛选 */
export const contentListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
  status: z.enum(CONTENT_STATUSES).optional(),
  categoryId: z.string().optional(),
  keyword: z.string().max(100).optional()
})

/** 批量操作 */
export const batchIdsSchema = z.object({ ids: z.array(z.string().min(1)).min(1).max(100) })
export const batchMoveSchema = z.object({
  ids: z.array(z.string().min(1)).min(1).max(100),
  categoryId: z.string().min(1)
})

/** 回滚指定版本 */
export const rollbackSchema = z.object({
  contentId: z.string().min(1),
  version: z.coerce.number().int().min(1)
})

/** 提交审核 */
export const submitAuditSchema = z.object({ id: z.string().min(1) })

/**
 * 合并模型动态字段后的完整校验器
 */
export function buildContentSchema(fields: FieldDef[]) {
  return contentBaseSchema.extend({ extraFields: buildModelSchema(fields) })
}
