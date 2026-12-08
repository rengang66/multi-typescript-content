import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import pLimit from 'p-limit';
import { bizError, JobHandlerRegistry, OutboxHandlerRegistry, pageArgs, pageResult, type PageQuery } from '../../common/src';
import { CONFIG_KEYS, ScheduledJobService, SystemConfigService } from '../../config/src';
import { ContentService, ContentStateService } from '../../content/src';
import { AppChannelAdapter, H5ChannelAdapter, MiniAppChannelAdapter, ThirdPartyNoopAdapter, WebChannelAdapter } from './adapters/channels';
import type { PublishChannelAdapter } from './adapters/publish-adapter';
import { PUBLISH_STATUS, RETRY_BACKOFF_SECONDS } from './publish.constants';
import { PublishPrismaService } from './prisma/publish.prisma.service';

/** 发布入参 */
export interface PublishRequest {
  contentId: string;
  channels?: string[];
  publishAt?: string | Date | null;
  operatorId?: string;
  version?: number;
}

/** 单渠道发布结果 */
interface ChannelResult {
  channel: string;
  status: string;
  error?: string;
}

/**
 * 发布服务：渠道适配器调度、定时发布、失败退避重试、下线与状态回写。
 */
@Injectable()
export class PublishService implements OnModuleInit {
  private readonly logger = new Logger(PublishService.name);
  private readonly adapters = new Map<string, PublishChannelAdapter>();

  constructor(
    private readonly prisma: PublishPrismaService,
    private readonly content: ContentService,
    private readonly contentState: ContentStateService,
    private readonly config: SystemConfigService,
    private readonly jobs: ScheduledJobService,
    private readonly events: EventEmitter2,
    private readonly outboxRegistry: OutboxHandlerRegistry,
    private readonly jobRegistry: JobHandlerRegistry,
    web: WebChannelAdapter,
    app: AppChannelAdapter,
    mini: MiniAppChannelAdapter,
    h5: H5ChannelAdapter,
    thirdParty: ThirdPartyNoopAdapter,
  ) {
    for (const adapter of [web, app, mini, h5, thirdParty]) {
      this.adapters.set(adapter.channel, adapter);
    }
  }

  /** 注册 Outbox 消费端与定时任务处理器（唯一注册点） */
  onModuleInit(): void {
    this.outboxRegistry.register('content.approved', async (message) => {
      const contentId = String(message.payload.contentId ?? '');
      if (contentId) await this.requestPublish({ contentId });
    });
    this.jobRegistry.register('PUBLISH', async (payload) => {
      await this.requestPublish({
        contentId: String(payload.contentId),
        channels: Array.isArray(payload.channels) ? (payload.channels as string[]) : undefined,
        version: Number(payload.version ?? 0) || undefined,
      });
    });
    this.jobRegistry.register('RETRY_PUBLISH', async (payload) => {
      await this.publishOne(String(payload.contentId), String(payload.channel), Number(payload.version));
    });
    this.jobRegistry.register('OFFLINE', async (payload) => {
      await this.offline(String(payload.contentId));
    });
  }

  /**
   * 手动/事件触发的发布入口。
   * @param request 发布请求
   */
  async requestPublish(request: PublishRequest) {
    const snapshot = await this.content.snapshotForPublish(request.contentId);
    const version = request.version ?? snapshot.currentVersion;
    const channels = this.resolveChannels(request.channels);

    for (const channel of channels) {
      await this.prisma.write(() =>
        this.prisma.publishRecord.upsert({
          where: { contentId_channel_version: { contentId: request.contentId, channel, version } },
          create: {
            contentId: request.contentId,
            channel,
            version,
            status: PUBLISH_STATUS.PENDING,
            titleSnapshot: snapshot.title,
          },
          update: { status: PUBLISH_STATUS.PENDING, titleSnapshot: snapshot.title },
        }),
      );
    }

    if (request.publishAt && new Date(request.publishAt).getTime() > Date.now()) {
      await this.jobs.enqueue(
        'PUBLISH',
        { contentId: request.contentId, channels, version },
        new Date(request.publishAt),
      );
      return { scheduled: true, runAt: new Date(request.publishAt).toISOString(), channels };
    }
    return this.deliver(request.contentId, channels, version);
  }

  /**
   * 执行各渠道发布并汇总结果。
   * @param contentId 内容 id
   * @param channels 渠道
   * @param version 版本
   */
  async deliver(contentId: string, channels: string[], version: number) {
    const snapshot = await this.content.snapshotForPublish(contentId);
    const limit = pLimit(10);
    const results = await Promise.all(
      channels.map((channel) => limit(() => this.publishOne(contentId, channel, version, snapshot))),
    );
    const failed = results.filter((item) => item.status !== PUBLISH_STATUS.SUCCESS);
    if (failed.length === 0) {
      await this.contentState.markPublished(contentId, version);
      this.emitResult(contentId, true, results);
      return { success: true, results };
    }
    this.emitResult(contentId, false, results);
    return { success: false, results };
  }

  /**
   * 单渠道发布（失败时按 30s/2min/10min 退避重试，最多 3 次）。
   * @param contentId 内容 id
   * @param channel 渠道
   * @param version 版本
   * @param snapshot 可选快照
   */
  async publishOne(
    contentId: string,
    channel: string,
    version: number,
    snapshot?: Awaited<ReturnType<ContentService['snapshotForPublish']>>,
  ): Promise<ChannelResult> {
    const adapter = this.adapters.get(channel);
    if (!adapter) {
      throw bizError.badRequest('error.publish.channelNotFound', { channel });
    }
    const contentSnapshot = snapshot ?? (await this.content.snapshotForPublish(contentId));
    const record = await this.prisma.publishRecord.upsert({
      where: { contentId_channel_version: { contentId, channel, version } },
      create: {
        contentId,
        channel,
        version,
        status: PUBLISH_STATUS.PENDING,
        titleSnapshot: contentSnapshot.title,
      },
      update: {},
    });

    try {
      await adapter.publish(
        { ...record, retryCount: record.retryCount },
        {
          contentId,
          siteId: contentSnapshot.siteId,
          categoryId: contentSnapshot.categoryId,
          title: contentSnapshot.title,
          summary: contentSnapshot.summary,
          urlAlias: contentSnapshot.urlAlias,
          version,
          body: contentSnapshot.body,
        },
      );
      await this.prisma.write(() =>
        this.prisma.publishRecord.update({
          where: { id: record.id },
          data: {
            status: PUBLISH_STATUS.SUCCESS,
            publishedAt: new Date(),
            errorMsg: adapter.placeholder ? 'PLACEHOLDER_NOOP' : null,
          },
        }),
      );
      return { channel, status: PUBLISH_STATUS.SUCCESS };
    } catch (error) {
      const message = (error as Error).message;
      const nextRetry = record.retryCount + 1;
      await this.prisma.write(() =>
        this.prisma.publishRecord.update({
          where: { id: record.id },
          data: { status: PUBLISH_STATUS.FAILED, errorMsg: message, retryCount: nextRetry },
        }),
      );
      const backoff = RETRY_BACKOFF_SECONDS[Math.min(record.retryCount, RETRY_BACKOFF_SECONDS.length - 1)];
      if (record.retryCount < RETRY_BACKOFF_SECONDS.length) {
        await this.jobs.enqueue(
          'RETRY_PUBLISH',
          { contentId, channel, version },
          new Date(Date.now() + backoff * 1000),
        );
      } else {
        this.logger.error(`[${channel}] 发布失败且达到重试上限：${contentId}@${version} ${message}`);
      }
      return { channel, status: PUBLISH_STATUS.FAILED, error: message };
    }
  }

  /**
   * 手动重试单条发布记录。
   * @param recordId 发布记录 id
   */
  async retryRecord(recordId: string) {
    const record = await this.prisma.publishRecord.findUnique({ where: { id: recordId } });
    if (!record) throw bizError.notFound('error.publish.recordNotFound');
    const result = await this.publishOne(record.contentId, record.channel, record.version);
    const remaining = await this.prisma.publishRecord.count({
      where: { contentId: record.contentId, version: record.version, status: { not: PUBLISH_STATUS.SUCCESS } },
    });
    if (remaining === 0) await this.contentState.markPublished(record.contentId, record.version);
    return result;
  }

  /**
   * 下线：逐渠道通知并回写内容状态。
   * @param contentId 内容 id
   * @param offlineAt 定时下线时间
   */
  async offline(contentId: string, offlineAt?: string | Date | null) {
    if (offlineAt && new Date(offlineAt).getTime() > Date.now()) {
      await this.jobs.enqueue('OFFLINE', { contentId }, new Date(offlineAt));
      return { scheduled: true };
    }
    const records = await this.prisma.publishRecord.findMany({ where: { contentId } });
    for (const record of records) {
      const adapter = this.adapters.get(record.channel);
      if (adapter) {
        try {
          await adapter.offline(contentId, record.version);
        } catch (error) {
          this.logger.warn(`[${record.channel}] 下线失败：${(error as Error).message}`);
        }
      }
    }
    await this.prisma.write(() =>
      this.prisma.publishRecord.updateMany({ where: { contentId }, data: { status: PUBLISH_STATUS.OFFLINE } }),
    );
    await this.contentState.markOffline(contentId);
    return { success: true, channels: records.length };
  }

  /**
   * 发布记录分页。
   * @param query 过滤条件
   */
  async listRecords(query: PageQuery & { contentId?: string; status?: string }) {
    const where = {
      ...(query.contentId ? { contentId: query.contentId } : {}),
      ...(query.status ? { status: query.status } : {}),
    };
    const [list, total] = await Promise.all([
      this.prisma.publishRecord.findMany({ where, orderBy: { createdAt: 'desc' }, ...pageArgs(query) }),
      this.prisma.publishRecord.count({ where }),
    ]);
    return pageResult(list, total, query);
  }

  /**
   * 解析目标渠道（默认取配置 publish.channels）。
   * @param channels 显式渠道
   */
  private resolveChannels(channels?: string[]): string[] {
    if (channels && channels.length > 0) return channels;
    const configured = this.config.get(CONFIG_KEYS.publishChannels, 'WEB,APP,MINIAPP,H5');
    return configured.split(',').map((item) => item.trim()).filter(Boolean);
  }

  /**
   * 发布结果通知作者。
   * @param contentId 内容 id
   * @param success 是否全部成功
   * @param results 明细
   */
  private emitResult(contentId: string, success: boolean, results: ChannelResult[]): void {
    void this.content
      .snapshotForPublish(contentId)
      .then((snapshot) => {
        this.events.emit('notification.dispatch', {
          userIds: [snapshot.creatorId],
          type: 'publish.result',
          titleKey: success ? 'notification.publishSuccess.title' : 'notification.publishFailed.title',
          titleArgs: { title: snapshot.title },
          bodyKey: success ? 'notification.publishSuccess.body' : 'notification.publishFailed.body',
          bodyArgs: { failed: results.filter((item) => item.status !== PUBLISH_STATUS.SUCCESS).length },
        });
      })
      .catch(() => undefined);
  }

  /**
   * 监听内容发布请求（避免 content → publish 的直接依赖）。
   * @param payload 请求负载
   */
  @OnEvent('content.publish.requested')
  async onPublishRequested(payload: { contentId: string; operatorId?: string }): Promise<void> {
    try {
      await this.requestPublish({ contentId: payload.contentId, operatorId: payload.operatorId });
    } catch (error) {
      this.logger.error(`处理发布请求失败：${(error as Error).message}`);
    }
  }
}
