import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { buildTree, wouldCreateCycle } from '../../common/utils/tree';
import { CreateCategoryDto, MoveCategoryDto, UpdateCategoryDto } from './dto/category.dto';

/**
 * 栏目树服务：内存建树、移动防环、删除保护。
 */
@Injectable()
export class CategoryService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 栏目树（一次查询建树，避免 N+1）。
   * @param siteId 可选站点过滤
   */
  async tree(siteId?: string) {
    const categories = await this.prisma.category.findMany({
      where: siteId ? { siteId } : undefined,
      include: {
        model: { select: { id: true, name: true, code: true } },
        _count: { select: { contents: { where: { deletedAt: null } } } },
      },
      orderBy: [{ sort: 'asc' }, { name: 'asc' }],
    });
    const nodes = categories.map((item) => ({
      id: item.id,
      siteId: item.siteId,
      parentId: item.parentId,
      name: item.name,
      url: item.url,
      template: item.template,
      modelId: item.modelId,
      modelName: item.model?.name ?? null,
      sortRule: item.sortRule,
      sort: item.sort,
      status: item.status,
      contentCount: item._count.contents,
    }));
    if (siteId) return buildTree(nodes);
    return nodes;
  }

  /**
   * 新建栏目。
   * @param dto 栏目信息
   */
  async create(dto: CreateCategoryDto) {
    const site = await this.prisma.site.findUnique({ where: { id: dto.siteId } });
    if (!site) throw new BadRequestException('站点不存在');
    if (dto.parentId) {
      const parent = await this.prisma.category.findFirst({ where: { id: dto.parentId, siteId: dto.siteId } });
      if (!parent) throw new BadRequestException('父栏目不存在或不属于该站点');
    }
    return this.prisma.category.create({
      data: {
        siteId: dto.siteId,
        parentId: dto.parentId ?? null,
        name: dto.name,
        url: dto.url,
        template: dto.template,
        modelId: dto.modelId ?? null,
        sortRule: dto.sortRule,
        sort: dto.sort ?? 0,
      },
    });
  }

  /**
   * 更新栏目。
   * @param id 栏目 id
   * @param dto 更新内容
   */
  async update(id: string, dto: UpdateCategoryDto) {
    await this.ensureExists(id);
    return this.prisma.category.update({
      where: { id },
      data: {
        name: dto.name,
        url: dto.url,
        template: dto.template,
        modelId: dto.modelId,
        sortRule: dto.sortRule,
        sort: dto.sort,
        status: dto.status,
      },
    });
  }

  /**
   * 移动栏目（禁止移动到自身或子孙节点）。
   * @param id 栏目 id
   * @param dto 新父节点与排序
   */
  async move(id: string, dto: MoveCategoryDto) {
    const target = await this.ensureExists(id);
    if (dto.parentId) {
      const parent = await this.prisma.category.findUnique({ where: { id: dto.parentId } });
      if (!parent) throw new BadRequestException('目标父栏目不存在');
      if (parent.siteId !== target.siteId) throw new BadRequestException('不能跨站点移动栏目');
    }
    const all = await this.prisma.category.findMany({ where: { siteId: target.siteId }, select: { id: true, parentId: true } });
    if (wouldCreateCycle(all, id, dto.parentId ?? null)) {
      throw new BadRequestException('不能把栏目移动到自身或子栏目下');
    }
    return this.prisma.category.update({
      where: { id },
      data: { parentId: dto.parentId ?? null, sort: dto.sort ?? target.sort },
    });
  }

  /**
   * 删除栏目（含内容或子栏目时返回 409）。
   * @param id 栏目 id
   */
  async remove(id: string) {
    await this.ensureExists(id);
    const [contentCount, childCount] = await this.prisma.$transaction([
      this.prisma.content.count({ where: { categoryId: id, deletedAt: null } }),
      this.prisma.category.count({ where: { parentId: id } }),
    ]);
    if (contentCount > 0) throw new BadRequestException(`栏目下存在 ${contentCount} 条内容，无法删除`);
    if (childCount > 0) throw new BadRequestException('栏目下存在子栏目，无法删除');
    await this.prisma.category.delete({ where: { id } });
    return { success: true };
  }

  /**
   * 校验栏目存在。
   * @param id 栏目 id
   */
  private async ensureExists(id: string) {
    const category = await this.prisma.category.findUnique({ where: { id } });
    if (!category) throw new NotFoundException('栏目不存在');
    return category;
  }
}
