import { Injectable } from '@nestjs/common';
import { BusinessException, bizError } from '../../common/src';
import { PUBLISH_ERRORS } from './publish.constants';
import { PublishPrismaService } from './prisma/publish.prisma.service';

/**
 * 站点与栏目服务（栏目使用物化路径维护子树）。
 */
@Injectable()
export class SiteService {
  constructor(private readonly prisma: PublishPrismaService) {}

  /** 站点列表 */
  async listSites() {
    return this.prisma.site.findMany({ orderBy: { createdAt: 'asc' } });
  }

  /**
   * 创建站点。
   * @param input 站点信息
   */
  async createSite(input: { name: string; code: string; status?: number }) {
    const exists = await this.prisma.site.findUnique({ where: { code: input.code } });
    if (exists) throw bizError.conflict('error.publish.siteCodeExists');
    const site = await this.prisma.write(() =>
      this.prisma.site.create({ data: { name: input.name, code: input.code, status: input.status ?? 1 } }),
    );
    return { id: site.id };
  }

  /**
   * 更新站点。
   * @param id 站点 id
   * @param input 更新内容
   */
  async updateSite(id: string, input: { name?: string; status?: number; config?: string | null }) {
    await this.prisma.write(() => this.prisma.site.update({ where: { id }, data: input }));
    return { success: true };
  }

  /**
   * 删除站点（存在栏目时拒绝）。
   * @param id 站点 id
   */
  async removeSite(id: string) {
    const categories = await this.prisma.category.count({ where: { siteId: id } });
    if (categories > 0) throw bizError.conflict('error.publish.siteInUse');
    await this.prisma.write(() => this.prisma.site.delete({ where: { id } }));
    return { success: true };
  }

  /**
   * 栏目列表/树。
   * @param siteId 站点过滤
   * @param tree 是否返回树
   */
  async listCategories(siteId?: string, tree = false) {
    const list = await this.prisma.category.findMany({
      where: siteId ? { siteId } : undefined,
      orderBy: [{ sort: 'asc' }, { createdAt: 'asc' }],
    });
    if (!tree) return list;
    const build = (parentId: string | null): unknown[] =>
      list
        .filter((item) => (item.parentId ?? null) === parentId)
        .map((item) => ({ ...item, children: build(item.id) }));
    return build(null);
  }

  /**
   * 创建栏目（path = parent.path + '/' + id）。
   * @param input 栏目信息
   */
  async createCategory(input: {
    siteId: string;
    parentId?: string;
    name: string;
    url?: string;
    template?: string;
    modelId?: string;
    sort?: number;
    sortRule?: string;
  }) {
    const parent = input.parentId
      ? await this.prisma.category.findUnique({ where: { id: input.parentId } })
      : null;
    if (input.parentId && !parent) throw bizError.notFound('error.publish.categoryNotFound');

    const created = await this.prisma.write(() =>
      this.prisma.category.create({
        data: {
          siteId: input.siteId,
          parentId: input.parentId ?? null,
          name: input.name,
          url: input.url ?? null,
          template: input.template ?? null,
          modelId: input.modelId ?? null,
          sort: input.sort ?? 0,
          sortRule: input.sortRule ?? 'WEIGHT',
          path: '',
        },
      }),
    );
    const path = parent ? `${parent.path}/${created.id}` : `/${created.id}`;
    await this.prisma.write(() => this.prisma.category.update({ where: { id: created.id }, data: { path } }));
    return { id: created.id, path };
  }

  /**
   * 更新栏目。
   * @param id 栏目 id
   * @param input 更新内容
   */
  async updateCategory(
    id: string,
    input: {
      name?: string;
      url?: string | null;
      template?: string | null;
      modelId?: string | null;
      sort?: number;
      sortRule?: string;
      seoConfig?: string | null;
    },
  ) {
    await this.prisma.write(() => this.prisma.category.update({ where: { id }, data: input }));
    return { success: true };
  }

  /**
   * 删除栏目（存在子栏目时拒绝）。
   * @param id 栏目 id
   */
  async removeCategory(id: string) {
    const children = await this.prisma.category.count({ where: { parentId: id } });
    if (children > 0) throw bizError.conflict('error.publish.categoryHasChildren');
    await this.prisma.write(() => this.prisma.category.delete({ where: { id } }));
    return { success: true };
  }

  /**
   * 移动栏目：禁止移动到自身子孙，事务内批量替换子树 path。
   * @param id 栏目 id
   * @param parentId 新父栏目（null 表示根）
   * @param sort 排序
   */
  async moveCategory(id: string, parentId: string | null | undefined, sort?: number) {
    const category = await this.prisma.category.findUnique({ where: { id } });
    if (!category) throw bizError.notFound('error.publish.categoryNotFound');

    const newParent = parentId ? await this.prisma.category.findUnique({ where: { id: parentId } }) : null;
    if (parentId && !newParent) throw bizError.notFound('error.publish.categoryNotFound');

    if (newParent && (newParent.id === id || newParent.path === category.path || newParent.path.startsWith(`${category.path}/`))) {
      throw new BusinessException(PUBLISH_ERRORS.CATEGORY_CYCLE, 'error.publish.categoryCycle', 400);
    }

    const oldPath = category.path;
    const newPath = newParent ? `${newParent.path}/${id}` : `/${id}`;
    const descendants = await this.prisma.category.findMany({
      where: { OR: [{ path: oldPath }, { path: { startsWith: `${oldPath}/` } }] },
    });

    await this.prisma.write(async () => {
      await this.prisma.$transaction(async (tx) => {
        for (const item of descendants) {
          const nextPath = item.path === oldPath ? newPath : `${newPath}${item.path.slice(oldPath.length)}`;
          await tx.category.update({ where: { id: item.id }, data: { path: nextPath } });
        }
        await tx.category.update({
          where: { id },
          data: { parentId: parentId ?? null, ...(sort !== undefined ? { sort } : {}) },
        });
      });
    });
    return { success: true, path: newPath, affected: descendants.length };
  }

  /**
   * 子树查询（单次 SQL：path = ? OR path LIKE ? || '/%'）。
   * @param id 栏目 id
   */
  async subtree(id: string) {
    const category = await this.prisma.category.findUnique({ where: { id } });
    if (!category) throw bizError.notFound('error.publish.categoryNotFound');
    return this.prisma.category.findMany({
      where: { OR: [{ path: category.path }, { path: { startsWith: `${category.path}/` } }] },
      orderBy: { path: 'asc' },
    });
  }
}
