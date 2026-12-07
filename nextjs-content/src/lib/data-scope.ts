/** 数据权限（纯函数模块，便于单元测试，不依赖 Prisma/Next） */
export interface DataScope {
  isAdmin: boolean
  siteIds: string[]
  categoryIds: string[] | null
}

/** 根据范围记录计算数据权限（null 栏目表示不限定） */
export function buildDataScopeFromScopes(
  scopes: { scopeType: string; scopeId: string }[],
  isAdmin: boolean
): DataScope {
  if (isAdmin) return { isAdmin: true, siteIds: [], categoryIds: null }
  const siteIds = scopes.filter((s) => s.scopeType === 'SITE').map((s) => s.scopeId)
  const categoryIds = scopes.filter((s) => s.scopeType === 'CATEGORY').map((s) => s.scopeId)
  return {
    isAdmin: false,
    siteIds,
    categoryIds: categoryIds.length > 0 ? categoryIds : null
  }
}

/** 将数据权限转换为 Prisma where 条件 */
export function dataScopeToContentWhere(scope: DataScope): {
  siteId?: { in: string[] }
  categoryId?: { in: string[] }
} {
  if (scope.isAdmin) return {}
  const where: { siteId?: { in: string[] }; categoryId?: { in: string[] } } = {}
  if (scope.siteIds.length > 0) where.siteId = { in: scope.siteIds }
  if (scope.categoryIds && scope.categoryIds.length > 0) where.categoryId = { in: scope.categoryIds }
  return where
}
