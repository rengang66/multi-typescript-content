import { Injectable } from '@nestjs/common';
import { ContentPrismaService } from './prisma/content.prisma.service';

/**
 * Outbox 事件写入：跨模块状态流转只通过事件表，由 scheduler 轮询投递。
 */
@Injectable()
export class ContentOutboxService {
  constructor(private readonly prisma: ContentPrismaService) {}

  /**
   * 写入一条待投递事件。
   * @param eventType 事件类型，例如 content.approved
   * @param payload 事件负载
   */
  async emit(eventType: string, payload: Record<string, unknown>): Promise<void> {
    await this.prisma.write(() =>
      this.prisma.outboxEvent.create({
        data: { eventType, payload: JSON.stringify(payload), status: 'PENDING' },
      }),
    );
  }
}
