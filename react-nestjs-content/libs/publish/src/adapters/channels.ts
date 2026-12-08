import { Injectable, Logger } from '@nestjs/common';
import { CONFIG_KEYS, SystemConfigService } from '../../../config/src';
import { PUBLISH_STATUS, type PublishChannel } from '../publish.constants';
import type { ContentSnapshot, PublishChannelAdapter, PublishRecordLike } from './publish-adapter';

/**
 * HTTP 推送渠道基类：目标 endpoint 来自配置（publish.endpoint.<channel>），未配置时按占位成功处理。
 */
export abstract class HttpChannelAdapter implements PublishChannelAdapter {
  abstract readonly channel: PublishChannel;
  protected readonly logger = new Logger(HttpChannelAdapter.name);

  constructor(protected readonly config: SystemConfigService) {}

  /**
   * 推送内容到渠道 endpoint。
   * @param record 发布记录
   * @param snapshot 内容快照
   */
  async publish(record: PublishRecordLike, snapshot: ContentSnapshot): Promise<void> {
    const endpoint = this.config.get(`publish.endpoint.${this.channel.toLowerCase()}`, '');
    if (!endpoint) {
      this.logger.log(`[${this.channel}] 未配置 endpoint，按占位发布处理：${snapshot.title}`);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Cms-Channel': this.channel },
        body: JSON.stringify({ recordId: record.id, snapshot }),
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new Error(`channel ${this.channel} 返回 ${response.status}`);
      }
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * 通知渠道下线。
   * @param contentId 内容 id
   * @param version 版本
   */
  async offline(contentId: string, version: number): Promise<void> {
    const endpoint = this.config.get(`publish.endpoint.${this.channel.toLowerCase()}`, '');
    if (!endpoint) {
      this.logger.log(`[${this.channel}] 未配置 endpoint，跳过下线推送：${contentId}@${version}`);
      return;
    }
    await fetch(`${endpoint}/offline`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contentId, version }),
    });
  }

  /**
   * 查询渠道状态（占位实现返回 SUCCESS）。
   */
  async status(): Promise<string> {
    return PUBLISH_STATUS.SUCCESS;
  }
}

/** Web 渠道 */
@Injectable()
export class WebChannelAdapter extends HttpChannelAdapter {
  readonly channel = 'WEB' as const;

  /**
   * @param config 系统配置服务
   */
  constructor(config: SystemConfigService) {
    super(config);
  }
}

/** App 渠道 */
@Injectable()
export class AppChannelAdapter extends HttpChannelAdapter {
  readonly channel = 'APP' as const;

  /**
   * @param config 系统配置服务
   */
  constructor(config: SystemConfigService) {
    super(config);
  }
}

/** 小程序渠道 */
@Injectable()
export class MiniAppChannelAdapter extends HttpChannelAdapter {
  readonly channel = 'MINIAPP' as const;

  /**
   * @param config 系统配置服务
   */
  constructor(config: SystemConfigService) {
    super(config);
  }
}

/** H5 渠道 */
@Injectable()
export class H5ChannelAdapter extends HttpChannelAdapter {
  readonly channel = 'H5' as const;

  /**
   * @param config 系统配置服务
   */
  constructor(config: SystemConfigService) {
    super(config);
  }
}

/**
 * 第三方渠道占位实现：只记录日志，明确标记为 PLACEHOLDER，避免被误判为真实发布。
 */
@Injectable()
export class ThirdPartyNoopAdapter implements PublishChannelAdapter {
  readonly channel = 'THIRD_PARTY' as const;
  readonly placeholder = true;
  private readonly logger = new Logger(ThirdPartyNoopAdapter.name);

  /**
   * @param record 发布记录
   * @param snapshot 内容快照
   */
  async publish(record: PublishRecordLike, snapshot: ContentSnapshot): Promise<void> {
    this.logger.warn(`[THIRD_PARTY][PLACEHOLDER] 未接入真实第三方渠道，记录日志：${record.id} ${snapshot.title}`);
  }

  /**
   * @param contentId 内容 id
   */
  async offline(contentId: string): Promise<void> {
    this.logger.warn(`[THIRD_PARTY][PLACEHOLDER] 跳过下线：${contentId}`);
  }

  /** 占位状态 */
  async status(): Promise<string> {
    return PUBLISH_STATUS.SUCCESS;
  }
}

/** 渠道配置键（用于文档与前端展示） */
export const PUBLISH_ENDPOINT_KEYS = {
  WEB: 'publish.endpoint.web',
  APP: 'publish.endpoint.app',
  MINIAPP: 'publish.endpoint.miniapp',
  H5: 'publish.endpoint.h5',
  THIRD_PARTY: CONFIG_KEYS.publishChannels,
} as const;
