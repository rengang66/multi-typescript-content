import { prisma } from './db'
import { logger } from './logger'

/** 默认系统配置（数据库无记录时生效） */
export const DEFAULT_CONFIG: Record<string, unknown> = {
  'upload.imageMaxSizeMb': 10,
  'upload.videoMaxSizeMb': 200,
  'upload.docMaxSizeMb': 50,
  'publish.defaultChannels': ['WEB', 'APP'],
  'audit.timeoutHours': 24,
  'audit.autoPublish': false,
  'sensitive.enabled': true,
  'logs.retentionDays': 180,
  'backup.retentionDays': 30,
  'site.defaultSiteId': ''
}

const CACHE_TTL_MS = 30_000

let cache: { at: number; values: Map<string, string> } | null = null

/** 从数据库加载全部配置（带 30s 缓存） */
export async function loadConfig(force = false): Promise<Map<string, string>> {
  if (!force && cache && Date.now() - cache.at < CACHE_TTL_MS) return cache.values
  try {
    const rows = await prisma.systemConfig.findMany()
    const values = new Map(rows.map((r) => [r.key, r.value]))
    cache = { at: Date.now(), values }
    return values
  } catch (error) {
    logger.warn({ err: error }, 'load system config failed, fallback to defaults')
    cache = { at: Date.now(), values: new Map() }
    return cache.values
  }
}

/**
 * 读取单个配置项（JSON 反序列化），缺失时返回默认值
 */
export async function getConfig<T = unknown>(key: string): Promise<T> {
  const values = await loadConfig()
  const raw = values.get(key)
  if (raw === undefined) return DEFAULT_CONFIG[key] as T
  try {
    return JSON.parse(raw) as T
  } catch {
    return raw as unknown as T
  }
}

/** 写入单个配置项并清空缓存 */
export async function setConfigValue(key: string, value: unknown): Promise<void> {
  await prisma.systemConfig.upsert({
    where: { key },
    create: { key, value: JSON.stringify(value) },
    update: { value: JSON.stringify(value) }
  })
  reloadConfig()
}

/** 清空内存配置缓存（配置保存后立即生效） */
export function reloadConfig(): void {
  cache = null
}
