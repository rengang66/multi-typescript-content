import type { ZodTypeAny } from 'zod'
import { ValidationError } from './errors'

/**
 * 安全解析 JSON 字符串：结构不符时抛出 ValidationError
 * @param raw 原始字符串（可为 null）
 * @param schema zod 校验器
 * @param fallback 为空时的默认值
 */
export function parseJson<T>(raw: string | null | undefined, schema: ZodTypeAny, fallback: T): T {
  if (!raw) return fallback
  try {
    const parsed = JSON.parse(raw) as unknown
    const result = schema.safeParse(parsed)
    if (!result.success) throw new ValidationError('JSON 数据结构不符合预期')
    return result.data as T
  } catch (error) {
    if (error instanceof ValidationError) throw error
    throw new ValidationError('JSON 解析失败')
  }
}

/**
 * 宽松解析 JSON，失败时返回默认值（用于非关键展示字段）
 */
export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

/** 序列化为 JSON 字符串（undefined 返回 null） */
export function toJson(value: unknown): string | null {
  if (value === undefined || value === null) return null
  return JSON.stringify(value)
}
