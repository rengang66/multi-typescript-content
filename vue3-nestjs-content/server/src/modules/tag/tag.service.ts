import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { buildPageResult, parsePagination } from '../../common/utils/pagination';
import { CreateTagDto, MergeTagDto, QueryTagDto, UpdateTagDto } from './dto/tag.dto';

/**
 * 标签服务：CRUD、使用次数统计、标签合并。
 */
@Injectable()
export class TagService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 分页查询标签（附带使用次数）。
   * @param query 查询条件
   */
  async list(query: QueryTagDto) {
    const params = parsePagination(query.page, query.pageSize);
    const where: Prisma.TagWhereInput = {};
    if (query.keyword) where.name = { contains: query.keyword };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.tag.count({ where }),
      this.prisma.tag.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: params.skip,
        take: params.take,
      }),
    ]);
    const counts = await this.countByTagIds(rows.map((row) => row.id));
    return buildPageResult(
      total,
      rows.map((row) => ({ ...row, contentCount: counts.get(row.id) ?? 0 })),
      params,
    );
  }

  /**
   * 新建标签（名称唯一）。
   * @param dto 标签信息
   */
  async create(dto: CreateTagDto) {
    const name = dto.name.trim();
    const exists = await this.prisma.tag.findUnique({ where: { name } });
    if (exists) throw new BadRequestException('标签名称已存在');
    return this.prisma.tag.create({ data: { name } });
  }

  /**
   * 重命名标签。
   * @param id 标签 id
   * @param dto 更新内容
   */
  async update(id: string, dto: UpdateTagDto) {
    await this.ensureExists(id);
    const name = dto.name?.trim();
    if (name) {
      const duplicated = await this.prisma.tag.findFirst({ where: { name, NOT: { id } } });
      if (duplicated) throw new BadRequestException('标签名称已存在');
    }
    return this.prisma.tag.update({ where: { id }, data: { name } });
  }

  /**
   * 删除标签（同时清理内容关联）。
   * @param id 标签 id
   */
  async remove(id: string) {
    await this.ensureExists(id);
    await this.prisma.$transaction(async (tx) => {
      await tx.contentTag.deleteMany({ where: { tagId: id } });
      await tx.tag.delete({ where: { id } });
    });
    return { success: true };
  }

  /**
   * 合并标签：把源标签的内容关联去重迁移到目标标签后删除源标签。
   * @param dto 合并参数
   */
  async merge(dto: MergeTagDto) {
    const target = await this.prisma.tag.findUnique({ where: { id: dto.targetTagId } });
    if (!target) throw new NotFoundException('目标标签不存在');
    const sourceIds = [...new Set(dto.sourceTagIds)].filter((id) => id !== dto.targetTagId);
    if (!sourceIds.length) throw new BadRequestException('请选择与目标标签不同的源标签');
    const sources = await this.prisma.tag.findMany({ where: { id: { in: sourceIds } } });
    if (sources.length !== sourceIds.length) throw new BadRequestException('部分源标签不存在');

    const moved = await this.prisma.$transaction(async (tx) => {
      const links = await tx.contentTag.findMany({
        where: { tagId: { in: sourceIds } },
        select: { contentId: true },
      });
      const contentIds = [...new Set(links.map((item) => item.contentId))];
      const linked = contentIds.length
        ? await tx.contentTag.findMany({
            where: { tagId: dto.targetTagId, contentId: { in: contentIds } },
            select: { contentId: true },
          })
        : [];
      const linkedIds = new Set(linked.map((item) => item.contentId));
      const pendingIds = contentIds.filter((contentId) => !linkedIds.has(contentId));

      await tx.contentTag.deleteMany({ where: { tagId: { in: sourceIds } } });
      if (pendingIds.length) {
        await tx.contentTag.createMany({
          data: pendingIds.map((contentId) => ({ contentId, tagId: dto.targetTagId })),
        });
      }
      await tx.tag.deleteMany({ where: { id: { in: sourceIds } } });
      return pendingIds.length;
    });

    return { targetTagId: dto.targetTagId, moved, removedTags: sourceIds.length };
  }

  /**
   * 标签使用统计：按内容关联数量倒序返回。
   */
  async stats() {
    const groups = await this.prisma.contentTag.groupBy({
      by: ['tagId'],
      where: { content: { deletedAt: null } },
      _count: { tagId: true },
      orderBy: { _count: { tagId: 'desc' } },
    });
    if (!groups.length) return [];
    const tags = await this.prisma.tag.findMany({
      where: { id: { in: groups.map((group) => group.tagId) } },
      select: { id: true, name: true },
    });
    const nameMap = new Map(tags.map((tag) => [tag.id, tag.name]));
    return groups.map((group) => ({
      id: group.tagId,
      name: nameMap.get(group.tagId) ?? '',
      count: group._count.tagId,
    }));
  }

  /** 校验标签存在 */
  private async ensureExists(id: string) {
    const tag = await this.prisma.tag.findUnique({ where: { id } });
    if (!tag) throw new NotFoundException('标签不存在');
    return tag;
  }

  /**
   * 批量统计标签在未删除内容上的使用次数。
   * @param tagIds 标签 id 列表
   */
  private async countByTagIds(tagIds: string[]): Promise<Map<string, number>> {
    const map = new Map<string, number>();
    if (!tagIds.length) return map;
    const groups = await this.prisma.contentTag.groupBy({
      by: ['tagId'],
      where: { tagId: { in: tagIds }, content: { deletedAt: null } },
      _count: { tagId: true },
    });
    groups.forEach((group) => map.set(group.tagId, group._count.tagId));
    return map;
  }
}
