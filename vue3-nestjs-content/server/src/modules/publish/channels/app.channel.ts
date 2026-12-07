import { Injectable, Logger } from '@nestjs/common';
import { CHANNEL_CODE } from '../../../common/constants/status';
import { ChannelAdapter, ChannelContent, PublishResult } from './channel.adapter';

/**
 * App 渠道适配器（Mock）：预留推送服务对接位。
 */
@Injectable()
export class AppChannel implements ChannelAdapter {
  readonly code = CHANNEL_CODE.APP;
  private readonly logger = new Logger(AppChannel.name);

  /** 发布到 App */
  async publish(content: ChannelContent): Promise<PublishResult> {
    this.logger.log(`[APP] 同步内容 ${content.id}`);
    return { success: true, message: 'App 渠道发布成功' };
  }

  /** 从 App 下线 */
  async offline(content: ChannelContent): Promise<PublishResult> {
    this.logger.log(`[APP] 下线内容 ${content.id}`);
    return { success: true, message: 'App 渠道下线成功' };
  }
}
