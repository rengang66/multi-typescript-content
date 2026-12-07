import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthUser } from '../../common/types';
import { DATA_SCOPE } from '../../common/constants/status';
import { collectDescendantIds } from '../../common/utils/tree';

/** 资源字段映射：不同表的站点/栏目/归属字段名可能不同 */
export interface DataScopeResource {
  siteField?: string;
  categoryField?: string;
  ownerField?: string;
}

/**
 * 数据权限服务：把用户数据范围翻译为 Prisma where 片段。
 */
@Injectable()
export class DataScopeService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 构建数据权限 where 片段。
   * @param user 当前用户
   * @param resource 字段映射
   */
  async buildWhere(user: AuthUser, resource: DataScopeResource = {}): Promise<Record<string, unknown>> {
    const siteField = resource.siteField ?? 'siteId';
    const categoryField = resource.categoryField ?? 'categoryId';
    const ownerField = resource.ownerField ?? 'createdBy';

    if (user.roleCodes.includes('SUPER_ADMIN') || user.dataScope === DATA_SCOPE.ALL) {
      return {};
    }
    if (user.dataScope === DATA_SCOPE.SITE) {
      return { [siteField]: { in: user.siteIds.length ? user.siteIds : ['__none__'] } };
    }
    if (user.dataScope === DATA_SCOPE.CATEGORY) {
      const ids = await this.resolveCategoryIds(user.categoryIds);
      return { [categoryField]: { in: ids.length ? ids : ['__none__'] } };
    }
    return { [ownerField]: user.id };
  }

  /**
   * 合并业务 where 与数据权限 where。
   * @param baseWhere 业务条件
   * @param scopeWhere 数据权限条件
   */
  mergeWhere(baseWhere: Record<string, unknown>, scopeWhere: Record<string, unknown>): Record<string, unknown> {
    if (Object.keys(scopeWhere).length === 0) return baseWhere;
    if (Object.keys(baseWhere).length === 0) return scopeWhere;
    return { AND: [baseWhere, scopeWhere] };
  }

  /**
   * 把授权栏目展开为子树 id 集合。
   * @param categoryIds 用户被授权的栏目
   */
  async resolveCategoryIds(categoryIds: string[]): Promise<string[]> {
    if (!categoryIds.length) return [];
    const categories = await this.prisma.category.findMany({ select: { id: true, parentId: true } });
    return collectDescendantIds(categories, categoryIds);
  }
}
