/**
 * JSON 字段读写工具：SQLite 无 JSON 类型，统一以 String 存储。
 */

/**
 * 安全解析 JSON 文本，失败时返回兜底值。
 * @param value 数据库中的字符串
 * @param fallback 解析失败或为空时的兜底值
 */
export function parseJson<T>(value: string | null | undefined, fallback: T): T {
  if (value === null || value === undefined || value === '') {
    return fallback;
  }
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

/**
 * 序列化对象为 JSON 文本，空值返回 null。
 * @param value 任意可序列化值
 */
export function stringifyJson(value: unknown): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  return JSON.stringify(value);
}

export const JsonField = {
  parse: parseJson,
  stringify: stringifyJson,
};
