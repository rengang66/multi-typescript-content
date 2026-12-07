import { z } from 'zod'
import { FIELD_TYPES } from './enums'

/** 字段选项（select 类型使用） */
export const fieldOptionSchema = z.object({
  label: z.string().min(1),
  value: z.string().min(1)
})

/** 内容模型字段定义 */
export const fieldDefSchema = z.object({
  key: z
    .string()
    .min(1)
    .max(50)
    .regex(/^[a-zA-Z][a-zA-Z0-9_]*$/, '字段 key 需以字母开头，仅含字母/数字/下划线'),
  label: z.string().min(1).max(50),
  type: z.enum(FIELD_TYPES),
  required: z.boolean().default(false),
  defaultValue: z.unknown().optional(),
  options: z.array(fieldOptionSchema).optional(),
  relation: z
    .object({
      model: z.literal('Content'),
      multiple: z.boolean()
    })
    .optional(),
  rules: z
    .object({
      min: z.number().optional(),
      max: z.number().optional(),
      pattern: z.string().optional()
    })
    .optional()
})

export type FieldDef = z.infer<typeof fieldDefSchema>
export const fieldDefsSchema = z.array(fieldDefSchema)

/**
 * 根据模型字段定义动态生成 extraFields 的 Zod 校验器
 * 新字段有默认值则用默认值，必填字段缺失即报错
 */
export function buildModelSchema(fields: FieldDef[]): z.ZodType<Record<string, unknown>> {
  const shape: Record<string, z.ZodTypeAny> = {}
  for (const field of fields) {
    let schema: z.ZodTypeAny
    if (field.type === 'number') {
      let num = z.coerce.number()
      if (typeof field.rules?.min === 'number') num = num.min(field.rules.min)
      if (typeof field.rules?.max === 'number') num = num.max(field.rules.max)
      schema = num
    } else if (field.type === 'date') {
      schema = z.preprocess((v) => (v === '' || v === null ? undefined : v), z.coerce.date())
    } else if (field.type === 'select') {
      const values = (field.options ?? []).map((o) => o.value)
      schema = values.length > 0 ? z.enum(values as [string, ...string[]]) : z.string()
    } else if (field.type === 'relation') {
      schema = z.union([z.string(), z.array(z.string())])
    } else {
      let str = z.string()
      if (typeof field.rules?.min === 'number') str = str.min(field.rules.min)
      if (typeof field.rules?.max === 'number') str = str.max(field.rules.max)
      if (field.rules?.pattern) str = str.regex(new RegExp(field.rules.pattern), '格式不正确')
      schema = str
    }

    if (field.defaultValue !== undefined && field.defaultValue !== null) {
      schema = schema.default(field.defaultValue as never)
    }
    if (!field.required) schema = schema.optional()
    shape[field.key] = schema
  }
  return z.object(shape) as unknown as z.ZodType<Record<string, unknown>>
}

/** 字段类型是否必填时的空值检查（用于删除/改类型兼容性） */
export function isFieldCompatible(from: FieldDef, to: FieldDef): { ok: boolean; reason?: string } {
  if (from.key !== to.key) return { ok: false, reason: '字段 key 不可修改' }
  if (from.type !== to.type) return { ok: false, reason: `字段 ${from.label} 类型由 ${from.type} 改为 ${to.type}，需先确认数据迁移` }
  return { ok: true }
}
