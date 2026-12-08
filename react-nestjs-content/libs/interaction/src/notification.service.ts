import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { pageArgs, pageResult, type PageQuery } from '../../common/src';
import { InteractionPrismaService } from './prisma/interaction.prisma.service';

/** 通知消息 */
export interface NotificationMessage {
  titleKey: string;
  titleArgs?: Record<string, unknown>;
  bodyKey?: string;
  bodyArgs?: Record<string, unknown>;
}

/**
 * 通知通道适配器：INBOX 落库真实可用，EMAIL/SMS 为 Log 占位。
 */
export interface NotificationChannelAdapter {
  readonly channel: 'INBOX' | 'EMAIL' | 'SMS';
  send(userId: string, message: NotificationMessage & { type: string }): Promise<void>;
}

/** 站内信通道：写入 Notification 表 */
@Injectable()
export class InboxChannelAdapter implements NotificationChannelAdapter {
  readonly channel = 'INBOX' as const;

  constructor(private readonly prisma: InteractionPrismaService) {}

  /**
   * @param userId 接收人
   * @param message 消息
   */
  async send(userId: string, message: NotificationMessage & { type: string }): Promise<void> {
    await this.prisma.write(() =>
      this.prisma.notification.create({
        data: {
          userId,
          type: message.type,
          titleKey: message.titleKey,
          titleArgs: message.titleArgs ? JSON.stringify(message.titleArgs) : null,
          bodyKey: message.bodyKey ?? null,
          bodyArgs: message.bodyArgs ? JSON.stringify(message.bodyArgs) : null,
          channel: 'INBOX',
        },
      }),
    );
  }
}

/** 邮件通道占位：仅记录日志 */
@Injectable()
export class EmailChannelAdapter implements NotificationChannelAdapter {
  readonly channel = 'EMAIL' as const;
  private readonly logger = new Logger(EmailChannelAdapter.name);

  /**
   * @param userId 接收人
   * @param message 消息
   */
  async send(userId: string, message: NotificationMessage & { type: string }): Promise<void> {
    this.logger.warn(`[PLACEHOLDER][EMAIL] 未配置邮件服务，仅记录：${userId} ${message.titleKey}`);
  }
}

/** 短信通道占位：仅记录日志 */
@Injectable()
export class SmsChannelAdapter implements NotificationChannelAdapter {
  readonly channel = 'SMS' as const;
  private readonly logger = new Logger(SmsChannelAdapter.name);

  /**
   * @param userId 接收人
   * @param message 消息
   */
  async send(userId: string, message: NotificationMessage & { type: string }): Promise<void> {
    this.logger.warn(`[PLACEHOLDER][SMS] 未配置短信服务，仅记录：${userId} ${message.titleKey}`);
  }
}

/**
 * 通知分发服务：按事件分发到配置的通道，INBOX 失败不阻断其它通道。
 */
@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);
  private readonly channels = new Map<string, NotificationChannelAdapter>();

  constructor(
    private readonly prisma: InteractionPrismaService,
    inbox: InboxChannelAdapter,
    email: EmailChannelAdapter,
    sms: SmsChannelAdapter,
  ) {
    for (const channel of [inbox, email, sms]) this.channels.set(channel.channel, channel);
  }

  /**
   * 监听通知分发事件（来源：审核、发布、系统公告）。
   * @param payload 事件负载
   */
  @OnEvent('notification.dispatch')
  async onDispatch(payload: {
    userIds: string[];
    type: string;
    titleKey: string;
    titleArgs?: Record<string, unknown>;
    bodyKey?: string;
    bodyArgs?: Record<string, unknown>;
    channels?: string[];
  }): Promise<void> {
    const channels = payload.channels ?? ['INBOX'];
    for (const userId of payload.userIds.filter(Boolean)) {
      for (const channelName of channels) {
        const adapter = this.channels.get(channelName);
        if (!adapter) {
          this.logger.warn(`未知通知通道：${channelName}`);
          continue;
        }
        try {
          await adapter.send(userId, payload);
        } catch (error) {
          this.logger.error(`通知发送失败（${channelName}/${userId}）：${(error as Error).message}`);
        }
      }
    }
  }

  /**
   * 通知分页。
   * @param userId 接收人
   * @param query 过滤条件
   */
  async list(userId: string, query: PageQuery & { unread?: boolean }) {
    const where = { userId, ...(query.unread ? { read: false } : {}) };
    const [list, total] = await Promise.all([
      this.prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' }, ...pageArgs(query) }),
      this.prisma.notification.count({ where }),
    ]);
    return pageResult(list, total, query);
  }

  /**
   * 标记已读（ids 为空则全部已读）。
   * @param userId 接收人
   * @param ids 通知 id
   */
  async markRead(userId: string, ids?: string[]) {
    const result = await this.prisma.write(() =>
      this.prisma.notification.updateMany({
        where: { userId, ...(ids && ids.length > 0 ? { id: { in: ids } } : { read: false }) },
        data: { read: true },
      }),
    );
    return { updated: result.count };
  }
}
