/**
 * 安全解析 JSON 字符串，失败返回兜底值。
 * @param raw JSON 文本
 * @param fallback 兜底值
 */
export function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/**
 * 序列化为 JSON；undefined 返回 null。
 * @param value 任意值
 */
export function stringifyJson(value: unknown): string | null {
  if (value === undefined) return null;
  return JSON.stringify(value);
}

/**
 * 安全解析 JSON 对象，失败返回 null（用于请求体内的 extFields）。
 * @param raw JSON 文本
 */
export function parseJsonObject(raw: string | null | undefined): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
