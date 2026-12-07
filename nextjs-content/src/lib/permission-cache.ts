/** 权限集合内存缓存（5 分钟），角色权限变更时按 userId 失效 */
const TTL_MS = 5 * 60 * 1000

const cache = new Map<string, { perms: Set<string>; expires: number }>()

/** 读取缓存的权限集合 */
export function getCachedPermissions(userId: string): Set<string> | null {
  const entry = cache.get(userId)
  if (!entry) return null
  if (entry.expires <= Date.now()) {
    cache.delete(userId)
    return null
  }
  return entry.perms
}

/** 写入权限集合缓存 */
export function setCachedPermissions(userId: string, perms: Set<string>): void {
  cache.set(userId, { perms, expires: Date.now() + TTL_MS })
}

/**
 * 失效权限缓存
 * @param userId 为空时清空全部（角色权限矩阵保存后使用）
 */
export function invalidatePermissionCache(userId?: string): void {
  if (userId) cache.delete(userId)
  else cache.clear()
}
