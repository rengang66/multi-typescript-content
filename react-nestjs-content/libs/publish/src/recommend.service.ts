import { Injectable } from '@nestjs/common';
import { bizError } from '../../common/src';
import { ContentService } from '../../content/src';
import { PublishPrismaService } from './prisma/publish.prisma.service';

/**
 * 推荐位服务：手动编排、生效时间窗过滤与批量替换。
 */
@Injectable()
export class RecommendService {
  constructor(
    private readonly prisma: PublishPrismaService,
    private readonly content: ContentService,
  ) {}

  /**
   * 推荐位列表。
   * @param siteId 站点过滤
   * @param onlyActive 仅返回生效窗口内的推荐位
   */
  async listSlots(siteId?: string, onlyActive = false) {
    const now = new Date();
    const slots = await this.prisma.recommendSlot.findMany({
      where: {
        ...(siteId ? { siteId } : {}),
        ...(onlyActive
          ? {
              AND: [
                { OR: [{ startAt: null }, { startAt: { lte: now } }] },
                { OR: [{ endAt: null }, { endAt: { gte: now } }] },
              ],
            }
          : {}),
      },
      include: { items: { orderBy: { sort: 'asc' } } },
      orderBy: { name: 'asc' },
    });
    return slots;
  }

  /**
   * 创建推荐位。
   * @param input 推荐位信息
   */
  async createSlot(input: {
    siteId: string;
    name: string;
    position: string;
    size?: string;
    startAt?: string;
    endAt?: string;
  }) {
    const slot = await this.prisma.write(() =>
      this.prisma.recommendSlot.create({
        data: {
          siteId: input.siteId,
          name: input.name,
          position: input.position,
          size: input.size ?? null,
          startAt: input.startAt ? new Date(input.startAt) : null,
          endAt: input.endAt ? new Date(input.endAt) : null,
        },
      }),
    );
    return { id: slot.id };
  }

  /**
   * 删除推荐位（级联删除条目）。
   * @param id 推荐位 id
   */
  async removeSlot(id: string) {
    await this.prisma.write(async () => {
      await this.prisma.recommendItem.deleteMany({ where: { slotId: id } });
      await this.prisma.recommendSlot.delete({ where: { id } });
    });
    return { success: true };
  }

  /**
   * 批量替换推荐条目（事务内完成，避免中间态）。
   * @param slotId 推荐位 id
   * @param items 条目
   */
  async replaceItems(slotId: string, items: Array<{ contentId: string; sort?: number }>) {
    const slot = await this.prisma.recommendSlot.findUnique({ where: { id: slotId } });
    if (!slot) throw bizError.notFound('error.publish.slotNotFound');

    for (const item of items) {
      await this.content.snapshotForPublish(item.contentId).catch(() => {
        throw bizError.badRequest('error.publish.recommendContentMissing', { contentId: item.contentId });
      });
    }

    await this.prisma.write(async () => {
      await this.prisma.$transaction(async (tx) => {
        await tx.recommendItem.deleteMany({ where: { slotId } });
        if (items.length > 0) {
          await tx.recommendItem.createMany({
            data: items.map((item, index) => ({
              slotId,
              contentId: item.contentId,
              sort: item.sort ?? index,
            })),
          });
        }
      });
    });
    return { success: true, count: items.length };
  }
}
