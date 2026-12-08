import { Injectable } from '@nestjs/common';
import { bizError } from '../../common/src';
import {
  assertTransit,
  CONTENT_STATUS,
  type ContentStatus,
} from './content.constants';
import { ContentPrismaService } from './prisma/content.prisma.service';
import { ContentOutboxService } from './outbox.service';

/**
 * 内容状态流转的唯一出口：所有状态变更必须经此服务。
 */
@Injectable()
export class ContentStateService {
  constructor(
    private readonly prisma: ContentPrismaService,
    private readonly outbox: ContentOutboxService,
  ) {}

  /**
   * 按状态机迁移内容状态（写入 Outbox 供其它模块消费）。
   * @param contentId 内容 id
   * @param to 目标状态
   * @param timestamps 附加时间字段
   */
  async changeStatus(
    contentId: string,
    to: ContentStatus,
    timestamps: { publishAt?: Date | null } = {},
  ): Promise<{ status: string }> {
    const content = await this.prisma.content.findUnique({ where: { id: contentId } });
    if (!content || content.deletedAt) throw bizError.notFound('error.content.notFound');
    assertTransit(content.status, to);

    await this.prisma.write(() =>
      this.prisma.content.update({
        where: { id: contentId },
        data: { status: to, ...(timestamps.publishAt !== undefined ? { publishAt: timestamps.publishAt } : {}) },
      }),
    );

    await this.outbox.emit(`content.${to.toLowerCase()}`, {
      contentId,
      from: content.status,
      to,
      siteId: content.siteId,
      categoryId: content.categoryId,
      creatorId: content.creatorId,
      version: content.currentVersion,
    });
    return { status: to };
  }

  /**
   * 发布成功后回写内容状态（由 publish 模块调用）。
   * @param contentId 内容 id
   * @param version 发布版本
   */
  async markPublished(contentId: string, version: number): Promise<{ status: string }> {
    const content = await this.prisma.content.findUnique({ where: { id: contentId } });
    if (!content) throw bizError.notFound('error.content.notFound');
    const target = CONTENT_STATUS.PUBLISHED;
    if (content.status === CONTENT_STATUS.PUBLISHED) return { status: content.status };
    assertTransit(content.status, target);
    await this.prisma.write(() =>
      this.prisma.content.update({
        where: { id: contentId },
        data: { status: target, publishAt: content.publishAt ?? new Date() },
      }),
    );
    await this.outbox.emit('content.published', {
      contentId,
      siteId: content.siteId,
      categoryId: content.categoryId,
      creatorId: content.creatorId,
      version,
    });
    return { status: target };
  }

  /**
   * 下线内容（由 publish 模块调用）。
   * @param contentId 内容 id
   */
  async markOffline(contentId: string): Promise<{ status: string }> {
    return this.changeStatus(contentId, CONTENT_STATUS.OFFLINE);
  }

  /**
   * 归档内容。
   * @param contentId 内容 id
   */
  async markArchived(contentId: string): Promise<{ status: string }> {
    return this.changeStatus(contentId, CONTENT_STATUS.ARCHIVED);
  }
}
