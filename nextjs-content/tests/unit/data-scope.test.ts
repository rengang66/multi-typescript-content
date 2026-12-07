import { describe, expect, it } from 'vitest'
import { buildDataScopeFromScopes, dataScopeToContentWhere } from '@/lib/data-scope'

describe('数据权限', () => {
  it('管理员不受限制', () => {
    const scope = buildDataScopeFromScopes([], true)
    expect(scope).toEqual({ isAdmin: true, siteIds: [], categoryIds: null })
    expect(dataScopeToContentWhere(scope)).toEqual({})
  })

  it('普通用户按站点与栏目限定', () => {
    const scope = buildDataScopeFromScopes(
      [
        { scopeType: 'SITE', scopeId: 'site-1' },
        { scopeType: 'CATEGORY', scopeId: 'cat-1' },
        { scopeType: 'CATEGORY', scopeId: 'cat-2' }
      ],
      false
    )
    expect(scope.siteIds).toEqual(['site-1'])
    expect(scope.categoryIds).toEqual(['cat-1', 'cat-2'])
    expect(dataScopeToContentWhere(scope)).toEqual({
      siteId: { in: ['site-1'] },
      categoryId: { in: ['cat-1', 'cat-2'] }
    })
  })

  it('未配置栏目范围时 categoryIds 为 null', () => {
    const scope = buildDataScopeFromScopes([{ scopeType: 'SITE', scopeId: 'site-1' }], false)
    expect(scope.categoryIds).toBeNull()
    expect(dataScopeToContentWhere(scope)).toEqual({ siteId: { in: ['site-1'] } })
  })

  it('无任何范围时生成空 where（仅能看无归属数据）', () => {
    const scope = buildDataScopeFromScopes([], false)
    expect(scope.siteIds).toEqual([])
    expect(dataScopeToContentWhere(scope)).toEqual({})
  })
})
