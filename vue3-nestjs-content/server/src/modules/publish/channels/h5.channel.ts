import { Injectable, Logger } from '@nestjs/common';
import { CHANNEL_CODE } from '../../../common/constants/status';
import { ChannelAdapter, ChannelContent, PublishResult } from './channel.adapter';

/**
 * H5 渠道适配器（Mock）。
 */
@Injectable()
export class H5Channel implements ChannelAdapter {
  readonly code = CHANNEL_CODE.H5;
  private readonly logger = new Logger(H5Channel.name);

  /** 发布到 H5 */
  async publish(content: ChannelContent): Promise<PublishResult> {
    this.logger.log(`[H5] 同步内容 ${content.id}`);
    return { success: true, message: 'H5 渠道发布成功' };
  }

  /** 从 H5 下线 */
  async offline(content: ChannelContent): Promise<PublishResult> {
    this.logger.log(`[H5] 下线内容 ${content.id}`);
    return { success: true, message: 'H5 渠道下线成功' };
  }
}
