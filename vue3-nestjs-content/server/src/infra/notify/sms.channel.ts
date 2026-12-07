import { Injectable, Logger } from '@nestjs/common';
import { NOTIFY_CHANNEL } from '../../common/constants/status';
import { NotifyChannel, NotifySendInput, NotifySendResult } from './notify.channel';

/**
 * 短信通道（Mock 实现）：仅打印日志，接入真实短信服务时替换本 provider。
 */
@Injectable()
export class SmsChannel implements NotifyChannel {
  /** 通道编码 */
  readonly code: string = NOTIFY_CHANNEL.SMS;
  private readonly logger = new Logger(SmsChannel.name);

  /**
   * 模拟发送短信，不产生外部调用。
   * @param input 发送入参
   */
  async send(input: NotifySendInput): Promise<NotifySendResult> {
    this.logger.log(`[Mock SMS] 用户=${input.userId} 标题=${input.title} 内容=${input.content}`);
    return { success: true, message: '短信通道为 Mock 实现，仅记录日志' };
  }
}
