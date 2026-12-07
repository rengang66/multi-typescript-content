import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { buildPageResult, parsePagination } from '../../common/utils/pagination';
import { NOTIFY_CHANNEL } from '../../common/constants/status';
import { NOTIFY_CHANNELS, NotifyChannel } from '../../infra/notify/notify.channel';

/** 内置通知模板编码 */
export const NOTIFY_TEMPLATE = {
  AUDIT_TASK: 'audit.task',
  AUDIT_RESULT: 'audit.result',
  PUBLISH_RESULT: 'publish.result',
  SYSTEM_NOTICE: 'system.notice',
} as const;

/** 模板变量：键值自由，模板内部自行兜底 */
type NotifyVars = Record<string, any>;

/** 模板渲染器：把变量渲染为标题与正文 */
interface NotifyRenderer {
  render: (vars: NotifyVars) => { title: string; content: string };
}

/** 单条发送明细 */
export interface NotifyDispatchDetail {
  userId: string;
  channel: string;
  success: boolean;
  message?: string;
}

/** 批量发送结果 */
export interface NotifyDispatchResult {
  total: number;
  sent: number;
  failed: number;
  details: NotifyDispatchDetail[];
}

/** 默认通知渠道：站内信 + 邮件 */
const DEFAULT_CHANNELS: string[] = [NOTIFY_CHANNEL.INBOX, NOTIFY_CHANNEL.EMAIL];

/** 内置模板渲染规则 */
const RENDERERS: Record<string, NotifyRenderer> = {
  [NOTIFY_TEMPLATE.AUDIT_TASK]: {
    render: (vars) => ({
      title: '【审核任务】您有新的待审核内容',
      content: `内容《${vars.contentTitle ?? vars.title ?? '未命名内容'}》已进入审核流程${
        vars.nodeName ? `（节点：${vars.nodeName}）` : ''
      }，请及时处理。`,
    }),
  },
  [NOTIFY_TEMPLATE.AUDIT_RESULT]: {
    render: (vars) => ({
      title: '【审核结果】内容审核结果通知',
      content: `内容《${vars.contentTitle ?? vars.title ?? '未命名内容'}》审核结果：${vars.result ?? '已完成'}${
        vars.comment ? `；审核意见：${vars.comment}` : ''
      }。`,
    }),
  },
  [NOTIFY_TEMPLATE.PUBLISH_RESULT]: {
    render: (vars) => ({
      title: '【发布结果】内容发布结果通知',
      content: `内容《${vars.contentTitle ?? vars.title ?? '未命名内容'}》在渠道 ${vars.channel ?? '默认渠道'} 的发布结果：${
        vars.status ?? '未知'
      }${vars.message ? `；说明：${vars.message}` : ''}。`,
    }),
  },
  [NOTIFY_TEMPLATE.SYSTEM_NOTICE]: {
    render: (vars) => ({
      title: vars.title ?? '【系统公告】',
      content: `${vars.content ?? ''}`,
    }),
  },
};

/**
 * 消息通知服务：按模板渲染后分发到各通知通道（站内信 / 邮件 / 短信）。
 */
@Injectable()
export class NotifyService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(NOTIFY_CHANNELS) private readonly channels: NotifyChannel[],
  ) {}

  /**
   * 按通道过滤出可用通道，未知编码忽略。
   * @param codes 目标通道编码
   */
  private resolveChannels(codes: string[]): NotifyChannel[] {
    const targets = codes?.length ? codes : DEFAULT_CHANNELS;
    return this.channels.filter((channel) => targets.includes(channel.code));
  }

  /**
   * 批量发送通知。
   * @param userIds 接收人 id 列表
   * @param template 模板编码：audit.task / audit.result / publish.result / system.notice
   * @param vars 模板变量
   * @param channels 目标通道，默认 ['INBOX','EMAIL']
   */
  async send(
    userIds: string[],
    template: string,
    vars: NotifyVars = {},
    channels: string[] = DEFAULT_CHANNELS,
  ): Promise<NotifyDispatchResult> {
    const renderer = RENDERERS[template];
    if (!renderer) throw new BadRequestException(`未知通知模板：${template}`);

    const targets = [...new Set((userIds ?? []).filter(Boolean))];
    if (!targets.length) return { total: 0, sent: 0, failed: 0, details: [] };

    const users = await this.prisma.user.findMany({
      where: { id: { in: targets } },
      select: { id: true, email: true },
    });
    const emailMap = new Map<string, string | null>(users.map((user) => [user.id, user.email]));
    const { title, content } = renderer.render(vars ?? {});
    const activeChannels = this.resolveChannels(channels);

    const details: NotifyDispatchDetail[] = [];
    for (const userId of targets) {
      for (const channel of activeChannels) {
        const result = await channel.send({
          userId,
          title,
          content,
          email: emailMap.get(userId) ?? null,
        });
        details.push({ userId, channel: channel.code, success: result.success, message: result.message });
      }
    }
    const sent = details.filter((item) => item.success).length;
    return { total: details.length, sent, failed: details.length - sent, details };
  }

  /**
   * 分页查询当前用户的站内信。
   * @param userId 用户 id
   * @param page 页码
   * @param pageSize 每页条数
   */
  async listMessages(userId: string, page?: unknown, pageSize?: unknown) {
    const params = parsePagination(page, pageSize);
    const where = { userId, channel: NOTIFY_CHANNEL.INBOX };
    const [total, list] = await this.prisma.$transaction([
      this.prisma.notifyMessage.count({ where }),
      this.prisma.notifyMessage.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: params.skip,
        take: params.take,
      }),
    ]);
    return buildPageResult(total, list, params);
  }

  /**
   * 统计当前用户未读站内信数量。
   * @param userId 用户 id
   */
  async unreadCount(userId: string): Promise<{ count: number }> {
    const count = await this.prisma.notifyMessage.count({
      where: { userId, channel: NOTIFY_CHANNEL.INBOX, readFlag: false },
    });
    return { count };
  }

  /**
   * 标记单条站内信为已读。
   * @param userId 用户 id（防止越权修改他人消息）
   * @param id 消息 id
   */
  async markRead(userId: string, id: string): Promise<{ success: boolean }> {
    const result = await this.prisma.notifyMessage.updateMany({
      where: { id, userId },
      data: { readFlag: true },
    });
    if (result.count === 0) throw new NotFoundException('消息不存在');
    return { success: true };
  }
}
