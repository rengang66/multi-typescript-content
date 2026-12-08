import { Injectable } from '@nestjs/common';
import { ConfigPrismaService } from './prisma/config.prisma.service';

/**
 * 定时任务队列服务：业务模块只负责入队，执行由 scheduler 统一消费。
 */
@Injectable()
export class ScheduledJobService {
  constructor(private readonly prisma: ConfigPrismaService) {}

  /**
   * 入队一个定时任务。
   * @param type 任务类型
   * @param payload 负载
   * @param runAt 执行时间
   */
  async enqueue(type: string, payload: Record<string, unknown>, runAt: Date): Promise<{ id: string }> {
    const job = await this.prisma.write(() =>
      this.prisma.scheduledJob.create({
        data: { type, payload: JSON.stringify(payload), runAt, status: 'PENDING' },
      }),
    );
    return { id: job.id };
  }

  /**
   * 查询任务列表。
   * @param status 状态过滤
   */
  async list(status?: string) {
    return this.prisma.scheduledJob.findMany({
      where: status ? { status } : undefined,
      orderBy: { runAt: 'asc' },
      take: 200,
    });
  }
}
