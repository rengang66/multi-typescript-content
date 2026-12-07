import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CONTENT_STATUS, FILL_MODE } from '../../common/constants/status';
import { parseJson, stringifyJson } from '../../common/utils/json-field';
import { buildPageResult, parsePagination } from '../../common/utils/pagination';
import { CreateRecommendSlotDto, QueryRecommendSlotDto, UpdateRecommendSlotDto } from './dto/recommend.dto';

/** 推荐位规则条件（存储于 RecommendSlot.rule） */
export interface RecommendRule {
  categoryId?: string;
  tagId?: string;
  limit?: number;
}

/** 预览条目使用的内容字段 */
const PREVIEW_SELECT = {
  id: true,
  title: true,
  coverUrl: true,
  publishedAt: true,
  status: true,
  deletedAt: true,
} satisfies Prisma.ContentSelect;

/** 带条目数的推荐位记录 */
type SlotWithCount = Prisma.RecommendSlotGetPayload<{ include: { _count: { select: { items: true } } } }>;

/** 预览条目结构 */
interface PreviewItemSource {
  id: string;
  title: string;
  coverUrl: string | null;
  publishedAt: Date | null;
}

/**
 * 推荐位服务：CRUD、手动编排、规则填充与生效窗口预览。
 */
@Injectable()
export class RecommendService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 分页查询推荐位（附带条目数）。
   * @param query 查询条件
   */
  async list(query: QueryRecommendSlotDto) {
    const params = parsePagination(query.page, query.pageSize);
    const where: Prisma.RecommendSlotWhereInput = {};
    if (query.siteId) where.siteId = query.siteId;
    if (query.keyword) where.name = { contains: query.keyword };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.recommendSlot.count({ where }),
      this.prisma.recommendSlot.findMany({
        where,
        include: { _count: { select: { items: true } } },
        orderBy: { createdAt: 'desc' },
        skip: params.skip,
        take: params.take,
      }),
    ]);
    return buildPageResult(
      total,
      rows.map((row) => this.toView(row)),
      params,
    );
  }

  /**
   * 推荐位详情（含条目内容摘要）。
   * @param id 推荐位 id
   */
  async detail(id: string) {
    const slot = await this.prisma.recommendSlot.findUnique({ where: { id } });
    if (!slot) throw new NotFoundException('推荐位不存在');
    const items = await this.prisma.recommendItem.findMany({
      where: { slotId: id },
      orderBy: { sort: 'asc' },
      include: { content: { select: PREVIEW_SELECT } },
    });
    return {
      ...slot,
      rule: parseJson<RecommendRule>(slot.rule, {}),
      items: items
        .filter((item) => item.content && item.content.deletedAt === null)
        .map((item) => ({ ...this.toPreviewItem(item.content, item.sort), itemId: item.id })),
    };
  }

  /**
   * 新建推荐位。
   * @param dto 推荐位信息
   */
  async create(dto: CreateRecommendSlotDto) {
    await this.ensureSite(dto.siteId);
    const slot = await this.prisma.recommendSlot.create({
      data: {
        name: dto.name.trim(),
        siteId: dto.siteId,
        position: dto.position,
        size: dto.size,
        style: dto.style,
        fillMode: dto.fillMode ?? FILL_MODE.MANUAL,
        rule: dto.rule === undefined ? null : stringifyJson(dto.rule),
        startAt: this.parseDate(dto.startAt, '生效开始时间') ?? null,
        endAt: this.parseDate(dto.endAt, '生效结束时间') ?? null,
      },
    });
    return { ...slot, rule: parseJson<RecommendRule>(slot.rule, {}) };
  }

  /**
   * 更新推荐位。
   * @param id 推荐位 id
   * @param dto 更新内容
   */
  async update(id: string, dto: UpdateRecommendSlotDto) {
    await this.ensureExists(id);
    if (dto.siteId) await this.ensureSite(dto.siteId);
    const slot = await this.prisma.recommendSlot.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        siteId: dto.siteId,
        position: dto.position,
        size: dto.size,
        style: dto.style,
        fillMode: dto.fillMode,
        rule: dto.rule === undefined ? undefined : stringifyJson(dto.rule),
        startAt: this.parseDate(dto.startAt, '生效开始时间'),
        endAt: this.parseDate(dto.endAt, '生效结束时间'),
      },
    });
    return { ...slot, rule: parseJson<RecommendRule>(slot.rule, {}) };
  }

  /**
   * 删除推荐位（条目随级联删除）。
   * @param id 推荐位 id
   */
  async remove(id: string) {
    await this.ensureExists(id);
    await this.prisma.recommendSlot.delete({ where: { id } });
    return { success: true };
  }

  /**
   * 全量替换推荐位条目：按传入顺序写入 sort（事务内完成）。
   * @param id 推荐位 id
   * @param contentIds 内容 id 列表（下标即排序）
   */
  async replaceItems(id: string, contentIds: string[]) {
    await this.ensureExists(id);
    const uniqueIds = [...new Set(contentIds)];
    if (uniqueIds.length) {
      const existsCount = await this.prisma.content.count({
        where: { id: { in: uniqueIds }, deletedAt: null },
      });
      if (existsCount !== uniqueIds.length) throw new BadRequestException('部分内容不存在或已删除');
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.recommendItem.deleteMany({ where: { slotId: id } });
      if (uniqueIds.length) {
        await tx.recommendItem.createMany({
          data: uniqueIds.map((contentId, index) => ({ slotId: id, contentId, sort: index })),
        });
      }
    });
    return { slotId: id, count: uniqueIds.length };
  }

  /**
   * 推荐位预览：先判断生效窗口，RULE 按规则查询已发布内容，MANUAL 按 sort 返回。
   * @param id 推荐位 id
   */
  async preview(id: string) {
    const slot = await this.ensureExists(id);
    const now = new Date();
    const active = (!slot.startAt || slot.startAt <= now) && (!slot.endAt || slot.endAt >= now);
    if (!active) {
      return { slotId: slot.id, name: slot.name, fillMode: slot.fillMode, active: false, items: [] };
    }

    if (slot.fillMode === FILL_MODE.RULE) {
      const rule = parseJson<RecommendRule>(slot.rule, {});
      const limit = Math.min(Math.max(Number(rule.limit ?? 10) || 10, 1), 50);
      const where: Prisma.ContentWhereInput = { deletedAt: null, status: CONTENT_STATUS.PUBLISHED };
      if (rule.categoryId) where.categoryId = rule.categoryId;
      if (rule.tagId) where.tags = { some: { tagId: rule.tagId } };
      const rows = await this.prisma.content.findMany({
        where,
        orderBy: [{ publishedAt: 'desc' }],
        take: limit,
        select: PREVIEW_SELECT,
      });
      return {
        slotId: slot.id,
        name: slot.name,
        fillMode: slot.fillMode,
        active: true,
        items: rows.map((row, index) => this.toPreviewItem(row, index)),
      };
    }

    const items = await this.prisma.recommendItem.findMany({
      where: { slotId: id },
      orderBy: { sort: 'asc' },
      include: { content: { select: PREVIEW_SELECT } },
    });
    return {
      slotId: slot.id,
      name: slot.name,
      fillMode: slot.fillMode,
      active: true,
      items: items
        .filter((item) => item.content && item.content.deletedAt === null)
        .map((item) => this.toPreviewItem(item.content, item.sort)),
    };
  }

  /** 推荐位转对外结构（解析 rule、暴露条目数） */
  private toView(slot: SlotWithCount) {
    const { _count, rule, ...rest } = slot;
    return { ...rest, rule: parseJson<RecommendRule>(rule, {}), itemCount: _count.items };
  }

  /** 内容行转预览条目 */
  private toPreviewItem(content: PreviewItemSource, sort: number) {
    return {
      id: content.id,
      title: content.title,
      coverUrl: content.coverUrl,
      publishedAt: content.publishedAt,
      sort,
    };
  }

  /**
   * 解析时间字符串：undefined 表示不修改，空串表示清空。
   * @param value 时间字符串
   * @param label 字段中文名（用于错误提示）
   */
  private parseDate(value: string | undefined, label: string): Date | null | undefined {
    if (value === undefined) return undefined;
    if (value.trim() === '') return null;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) throw new BadRequestException(`${label}格式不正确`);
    return date;
  }

  /**
   * 校验站点存在。
   * @param siteId 站点 id
   */
  private async ensureSite(siteId: string): Promise<void> {
    const site = await this.prisma.site.findUnique({ where: { id: siteId } });
    if (!site) throw new BadRequestException('站点不存在');
  }

  /** 校验推荐位存在 */
  private async ensureExists(id: string) {
    const slot = await this.prisma.recommendSlot.findUnique({ where: { id } });
    if (!slot) throw new NotFoundException('推荐位不存在');
    return slot;
  }
}
