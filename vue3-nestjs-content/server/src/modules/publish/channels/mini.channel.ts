import { Injectable, Logger } from '@nestjs/common';
import { CHANNEL_CODE } from '../../../common/constants/status';
import { ChannelAdapter, ChannelContent, PublishResult } from './channel.adapter';

/**
 * 小程序渠道适配器（Mock）：预留内容同步接口。
 */
@Injectable()
export class MiniChannel implements ChannelAdapter {
  readonly code = CHANNEL_CODE.MINI;
  private readonly logger = new Logger(MiniChannel.name);

  /** 发布到小程序 */
  async publish(content: ChannelContent): Promise<PublishResult> {
    this.logger.log(`[MINI] 同步内容 ${content.id}`);
    return { success: true, message: '小程序渠道发布成功' };
  }

  /** 从小程序下线 */
  async offline(content: ChannelContent): Promise<PublishResult> {
    this.logger.log(`[MINI] 下线内容 ${content.id}`);
    return { success: true, message: '小程序渠道下线成功' };
  }
}
