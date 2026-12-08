import type { DataScopeKind } from '../types';

/** CATEGORY / SITE 范围为空时使用的“永不命中”条件 */
const NEVER_MATCH = '__cms_never_match__';

/**
 * 构造 Prisma where 片段：把数据权限转换为可合并的查询条件。
 * @param scope 数据范围类型
 * @param scopeValue 站点/栏目 id 数组（SITE/CATEGORY 使用）
 * @param userId 当前用户 id（SELF 使用）
 * @param fields 字段映射（默认 siteId/categoryId/creatorId）
 */
export function buildDataScopeWhere(
  scope: DataScopeKind,
  scopeValue: string[],
  userId: string,
  fields: { siteId?: string; categoryId?: string; creatorId?: string } = {},
): Record<string, unknown> {
  const siteField = fields.siteId ?? 'siteId';
  const categoryField = fields.categoryId ?? 'categoryId';
  const creatorField = fields.creatorId ?? 'creatorId';

  switch (scope) {
    case 'SITE':
      return { [siteField]: { in: scopeValue.length > 0 ? scopeValue : [NEVER_MATCH] } };
    case 'CATEGORY':
      return { [categoryField]: { in: scopeValue.length > 0 ? scopeValue : [NEVER_MATCH] } };
    case 'SELF':
      return { [creatorField]: userId };
    case 'ALL':
    default:
      return {};
  }
}

/**
 * 合并多个 where 条件（浅合并，数组条件取交集需调用方保证字段唯一）。
 * @param base 基础条件
 * @param scopes 待合并条件
 */
export function mergeWhere(base: Record<string, unknown>, ...scopes: Record<string, unknown>[]): Record<string, unknown> {
  return Object.assign({}, base, ...scopes);
}
