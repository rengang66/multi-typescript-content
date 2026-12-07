import { BadRequestException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { NotifyService } from '../notify/notify.service';
import { buildPageResult, parsePagination } from '../../common/utils/pagination';
import { stringifyJson } from '../../common/utils/json-field';
import { assertTransit } from '../content/content-state-machine';
import {
  CONTENT_STATUS,
  PUBLISH_ACTION,
  PUBLISH_MODE,
  PUBLISH_STATUS,
} from '../../common/constants/status';
import { CHANNEL_ADAPTERS, ChannelAdapter, ChannelContent } from './channels/channel.adapter';
import { PublishDto, QueryPublishRecordDto, UpdateChannelDto } from './dto/publish.dto';

/** 渠道分发结果 */
export interface ChannelDispatchResult {
  channel: string;
  success: boolean;
  message?: string;
}

/**
 * 发布服务：多渠道分发、失败重试、定时发布与下线。
 */
@Injectable()
export class PublishService {
  private readonly logger = new Logger(PublishService.name);
  private readonly adapterMap = new Map<string, ChannelAdapter>();

  constructor(
    private readonly prisma: PrismaService,
    @Inject(CHANNEL_ADAPTERS) adapters: ChannelAdapter[],
    private readonly notifyService: NotifyService,
  ) {
    adapters.forEach((adapter) => this.adapterMap.set(adapter.code, adapter));
  }

  /**
   * 发布内容：即时发布或登记定时发布。
   * @param dto 发布参数
   * @param operatorId 操作人
   */
  async publish(dto: PublishDto, operatorId: string) {
    const content = await this.prisma.content.findFirst({ where: { id: dto.contentId, deletedAt: null } });
    if (!content) throw new NotFoundException('内容不存在');

    if (dto.mode === PUBLISH_MODE.SCHEDULED) {
      if (!dto.scheduledAt) throw new BadRequestException('定时发布必须指定 scheduledAt');
      const scheduledAt = new Date(dto.scheduledAt);
      if (Number.isNaN(scheduledAt.getTime())) throw new BadRequestException('定时发布时间格式不正确');
      await this.prisma.content.update({
        where: { id: content.id },
        data: { publishMode: PUBLISH_MODE.SCHEDULED, scheduledAt },
      });
      return { scheduled: true, scheduledAt };
    }

    if (content.status === CONTENT_STATUS.AUDITING) {
      throw new BadRequestException('内容审核中，不能发布');
    }
    const channelCodes = await this.resolveChannels(dto.channels);
    const results = await this.publishNow(content, channelCodes, operatorId);
    return { scheduled: false, allSuccess: results.every((item) => item.success), results };
  }

  /**
   * 下线内容：逐渠道下线，全部成功后置 OFFLINE。
   * @param contentId 内容 id
   * @param operatorId 操作人
   */
  async offlineContent(contentId: string, operatorId: string) {
    const content = await this.prisma.content.findFirst({ where: { id: contentId, deletedAt: null } });
    if (!content) throw new NotFoundException('内容不存在');
    assertTransit(content.status, CONTENT_STATUS.OFFLINE);
    const channelCodes = await this.resolveChannels();
    const results = await this.dispatch(content, channelCodes, PUBLISH_ACTION.OFFLINE, operatorId);
    const allSuccess = results.every((item) => item.success);
    if (allSuccess) {
      await this.prisma.content.update({
        where: { id: contentId },
        data: { status: CONTENT_STATUS.OFFLINE, offlinedAt: new Date(), updatedBy: operatorId },
      });
    }
    return { allSuccess, results };
  }

  /**
   * 发布记录分页查询。
   * @param query 查询条件
   */
  async listRecords(query: QueryPublishRecordDto) {
    const params = parsePagination(query.page, query.pageSize);
    const where: Record<string, unknown> = {};
    if (query.contentId) where.contentId = query.contentId;
    if (query.status) where.status = query.status;
    if (query.channel) where.channel = query.channel;
    if (query.keyword) where.content = { title: { contains: query.keyword } };
    const [total, list] = await this.prisma.$transaction([
      this.prisma.publishRecord.count({ where }),
      this.prisma.publishRecord.findMany({
        where,
        include: { content: { select: { id: true, title: true, status: true } } },
        orderBy: { createdAt: 'desc' },
        skip: params.skip,
        take: params.take,
      }),
    ]);
    return buildPageResult(total, list, params);
  }

  /**
   * 手动重试单条失败记录。
   * @param recordId 记录 id
   * @param operatorId 操作人
   */
  async retryRecord(recordId: string, operatorId: string) {
    const record = await this.prisma.publishRecord.findUnique({
      where: { id: recordId },
      include: { content: true },
    });
    if (!record) throw new NotFoundException('发布记录不存在');
    if (record.status !== PUBLISH_STATUS.FAILED) throw new BadRequestException('仅失败记录可重试');
    if (record.retryCount >= 3) throw new BadRequestException('重试次数已达上限（3 次）');
    return this.executeRetry(record, operatorId);
  }

  /**
   * 扫描可重试的失败记录（scheduler 调用，幂等）。
   */
  async retryFailedRecords(): Promise<number> {
    const now = new Date();
    const records = await this.prisma.publishRecord.findMany({
      where: {
        status: PUBLISH_STATUS.FAILED,
        retryCount: { lt: 3 },
        OR: [{ nextRetryAt: null }, { nextRetryAt: { lte: now } }],
      },
      include: { content: true },
      take: 50,
    });
    for (const record of records) {
      await this.executeRetry(record, 'system');
    }
    return records.length;
  }

  /**
   * 执行到点的定时发布（scheduler 调用，幂等）。
   */
  async publishScheduled(): Promise<number> {
    const now = new Date();
    const contents = await this.prisma.content.findMany({
      where: {
        status: CONTENT_STATUS.APPROVED,
        publishMode: PUBLISH_MODE.SCHEDULED,
        scheduledAt: { lte: now },
        deletedAt: null,
      },
      take: 50,
    });
    let count = 0;
    for (const content of contents) {
      const codes = await this.resolveChannels();
      const results = await this.publishNow(content, codes, 'system');
      if (results.every((item) => item.success)) count += 1;
    }
    return count;
  }

  /** 渠道配置列表 */
  listChannels() {
    return this.prisma.channelConfig.findMany({ orderBy: { code: 'asc' } });
  }

  /**
   * 更新渠道启停与配置。
   * @param code 渠道编码
   * @param dto 更新内容
   */
  async updateChannel(code: string, dto: UpdateChannelDto) {
    const channel = await this.prisma.channelConfig.findUnique({ where: { code } });
    if (!channel) throw new NotFoundException('渠道不存在');
    return this.prisma.channelConfig.update({
      where: { code },
      data: {
        enabled: dto.enabled,
        config: dto.config === undefined ? undefined : stringifyJson(dto.config),
      },
    });
  }

  /**
   * 内容即时发布到指定渠道，并更新内容状态。
   * @param content 内容
   * @param channelCodes 渠道列表
   * @param operatorId 操作人
   */
  private async publishNow(
    content: { id: string; status: string; createdBy: string; title: string },
    channelCodes: string[],
    operatorId: string,
  ): Promise<ChannelDispatchResult[]> {
    if (content.status !== CONTENT_STATUS.PUBLISHED) {
      assertTransit(content.status, CONTENT_STATUS.PUBLISHED);
    }
    const fullContent = await this.prisma.content.findUniqueOrThrow({ where: { id: content.id } });
    const results = await this.dispatch(fullContent, channelCodes, PUBLISH_ACTION.PUBLISH, operatorId);
    const allSuccess = results.every((item) => item.success);
    if (allSuccess) {
      await this.prisma.content.update({
        where: { id: content.id },
        data: {
          status: CONTENT_STATUS.PUBLISHED,
          publishedAt: new Date(),
          publishMode: PUBLISH_MODE.MANUAL,
          scheduledAt: null,
          updatedBy: operatorId,
        },
      });
      await this.notifyService.send([content.createdBy], 'publish.result', {
        contentTitle: content.title,
        result: '发布成功',
      });
    } else {
      const failed = results.filter((item) => !item.success).map((item) => item.channel).join('、');
      await this.notifyService.send([content.createdBy], 'publish.result', {
        contentTitle: content.title,
        result: `发布失败：${failed}`,
      });
    }
    return results;
  }

  /**
   * 逐渠道调用适配器并写发布记录（事务外执行 HTTP/IO）。
   * @param content 内容
   * @param channelCodes 渠道列表
   * @param action 动作
   * @param operatorId 操作人
   */
  private async dispatch(
    content: Record<string, any>,
    channelCodes: string[],
    action: string,
    operatorId: string,
  ): Promise<ChannelDispatchResult[]> {
    const results: ChannelDispatchResult[] = [];
    for (const code of channelCodes) {
      const adapter = this.adapterMap.get(code);
      if (!adapter) {
        results.push({ channel: code, success: false, message: '渠道未注册适配器' });
        continue;
      }
      const record = await this.prisma.publishRecord.create({
        data: { contentId: content.id, channel: code, action, status: PUBLISH_STATUS.PENDING, operatorId },
      });
      try {
        const result =
          action === PUBLISH_ACTION.PUBLISH
            ? await adapter.publish(content as ChannelContent)
            : await adapter.offline(content as ChannelContent);
        await this.prisma.publishRecord.update({
          where: { id: record.id },
          data: {
            status: result.success ? PUBLISH_STATUS.SUCCESS : PUBLISH_STATUS.FAILED,
            message: result.message ?? null,
            nextRetryAt: result.success ? null : new Date(Date.now() + 5 * 60 * 1000),
          },
        });
        results.push({ channel: code, success: result.success, message: result.message });
      } catch (error) {
        const message = (error as Error).message;
        this.logger.warn(`[${code}] ${action} 失败：${message}`);
        await this.prisma.publishRecord.update({
          where: { id: record.id },
          data: {
            status: PUBLISH_STATUS.FAILED,
            message,
            nextRetryAt: new Date(Date.now() + 5 * 60 * 1000),
          },
        });
        results.push({ channel: code, success: false, message });
      }
    }
    return results;
  }

  /**
   * 重试执行：指数退避，成功后同步内容状态。
   * @param record 发布记录（含内容）
   * @param operatorId 操作人
   */
  private async executeRetry(record: Record<string, any>, operatorId: string) {
    const adapter = this.adapterMap.get(record.channel);
    if (!adapter) throw new BadRequestException('渠道未注册适配器');
    const retryCount = record.retryCount + 1;
    let success = false;
    let message = '';
    try {
      const result =
        record.action === PUBLISH_ACTION.PUBLISH
          ? await adapter.publish(record.content as ChannelContent)
          : await adapter.offline(record.content as ChannelContent);
      success = result.success;
      message = result.message ?? '';
    } catch (error) {
      message = (error as Error).message;
    }
    const nextRetryAt = success ? null : new Date(Date.now() + Math.pow(2, retryCount) * 5 * 60 * 1000);
    const updated = await this.prisma.publishRecord.update({
      where: { id: record.id },
      data: {
        status: success ? PUBLISH_STATUS.SUCCESS : PUBLISH_STATUS.FAILED,
        retryCount,
        message,
        nextRetryAt,
        operatorId,
      },
    });
    if (success) {
      if (record.action === PUBLISH_ACTION.PUBLISH) {
        await this.prisma.content.update({
          where: { id: record.contentId },
          data: { status: CONTENT_STATUS.PUBLISHED, publishedAt: new Date() },
        });
      } else {
        await this.prisma.content.update({
          where: { id: record.contentId },
          data: { status: CONTENT_STATUS.OFFLINE, offlinedAt: new Date() },
        });
      }
    }
    return updated;
  }

  /**
   * 解析本次需要发布的渠道：显式指定优先，否则取启用的渠道配置。
   * @param codes 显式渠道
   */
  private async resolveChannels(codes?: string[]): Promise<string[]> {
    if (codes && codes.length) return [...new Set(codes)];
    const enabled = await this.prisma.channelConfig.findMany({ where: { enabled: true }, select: { code: true } });
    if (enabled.length) return enabled.map((item) => item.code);
    return [...this.adapterMap.keys()];
  }
}
