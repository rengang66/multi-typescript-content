import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { NOTIFY_CHANNEL } from '../../common/constants/status';
import { NotifyChannel, NotifySendInput, NotifySendResult } from './notify.channel';

/**
 * 站内信通道：消息落 NotifyMessage 表，供站内消息列表读取。
 */
@Injectable()
export class InboxChannel implements NotifyChannel {
  /** 通道编码 */
  readonly code: string = NOTIFY_CHANNEL.INBOX;

  constructor(private readonly prisma: PrismaService) {}

  /**
   * 写入一条站内信。
   * @param input 发送入参
   */
  async send(input: NotifySendInput): Promise<NotifySendResult> {
    try {
      await this.prisma.notifyMessage.create({
        data: {
          userId: input.userId,
          title: input.title,
          content: input.content,
          channel: this.code,
        },
      });
      return { success: true };
    } catch (error) {
      return { success: false, message: `站内信写入失败：${(error as Error).message}` };
    }
  }
}
