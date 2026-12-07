import { Injectable, Logger } from '@nestjs/common';
import { CHANNEL_CODE } from '../../../common/constants/status';
import { parseJson } from '../../../common/utils/json-field';
import { PrismaService } from '../../../prisma/prisma.service';
import { ChannelAdapter, ChannelContent, PublishResult } from './channel.adapter';

/** 第三方渠道配置 */
interface ThirdPartyConfig {
  callbackUrl?: string;
  token?: string;
}

/**
 * 第三方渠道适配器：读取 ChannelConfig.config.callbackUrl 回调外部系统。
 */
@Injectable()
export class ThirdPartyChannel implements ChannelAdapter {
  readonly code = CHANNEL_CODE.THIRD;
  private readonly logger = new Logger(ThirdPartyChannel.name);

  constructor(private readonly prisma: PrismaService) {}

  /** 回调第三方发布接口 */
  async publish(content: ChannelContent): Promise<PublishResult> {
    return this.callback('PUBLISH', content);
  }

  /** 回调第三方下线接口 */
  async offline(content: ChannelContent): Promise<PublishResult> {
    return this.callback('OFFLINE', content);
  }

  /**
   * 执行外部 HTTP 回调（未配置 URL 时视为跳过成功）。
   * @param action 动作
   * @param content 内容
   */
  private async callback(action: 'PUBLISH' | 'OFFLINE', content: ChannelContent): Promise<PublishResult> {
    const channel = await this.prisma.channelConfig.findUnique({ where: { code: this.code } });
    const config = parseJson<ThirdPartyConfig>(channel?.config ?? null, {});
    if (!config.callbackUrl) {
      this.logger.log(`[THIRD] 未配置回调地址，跳过 ${action} ${content.id}`);
      return { success: true, message: '未配置回调地址，已跳过' };
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch(config.callbackUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(config.token ? { Authorization: `Bearer ${config.token}` } : {}),
        },
        body: JSON.stringify({ action, contentId: content.id, title: content.title }),
        signal: controller.signal,
      });
      if (!response.ok) {
        return { success: false, message: `第三方返回 ${response.status}` };
      }
      return { success: true, message: '第三方回调成功' };
    } catch (error) {
      this.logger.warn(`[THIRD] 回调失败：${(error as Error).message}`);
      return { success: false, message: `第三方回调失败：${(error as Error).message}` };
    } finally {
      clearTimeout(timer);
    }
  }
}
