import { Injectable, Logger } from '@nestjs/common';
import { CHANNEL_CODE } from '../../../common/constants/status';
import { ChannelAdapter, ChannelContent, PublishResult } from './channel.adapter';

/**
 * Web 站点渠道：本期写入发布记录即视为成功（静态化预留在适配器内部实现）。
 */
@Injectable()
export class WebChannel implements ChannelAdapter {
  readonly code = CHANNEL_CODE.WEB;
  private readonly logger = new Logger(WebChannel.name);

  /** 发布到 Web 站点 */
  async publish(content: ChannelContent): Promise<PublishResult> {
    this.logger.log(`[WEB] 发布内容 ${content.id} - ${content.title}`);
    return { success: true, message: 'Web 站点发布成功' };
  }

  /** 从 Web 站点下线 */
  async offline(content: ChannelContent): Promise<PublishResult> {
    this.logger.log(`[WEB] 下线内容 ${content.id}`);
    return { success: true, message: 'Web 站点下线成功' };
  }
}
