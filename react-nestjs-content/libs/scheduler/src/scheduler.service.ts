import fs from 'node:fs/promises';
import path from 'node:path';
import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Cron, Interval } from '@nestjs/schedule';
import {
  ensureDir,
  JobHandlerRegistry,
  OutboxHandlerRegistry,
  resolveRuntimePath,
} from '../../common/src';
import { AuthPrismaService, OperationLogService } from '../../auth/src';
import { ConfigPrismaService } from '../../config/src';
import { AuditService, ContentPrismaService, VersionService } from '../../content/src';
import { PublishPrismaService } from '../../publish/src';
import { InteractionPrismaService } from '../../interaction/src';
import { MediaPrismaService } from '../../media/src';
import { AnalyticsService, AnalyticsPrismaService } from '../../analytics/src';

/**
 * 调度器：定时任务轮询、Outbox 投递、审核超时提醒、每日清理与 SQLite 快照备份。
 */
@Injectable()
export class SchedulerService implements OnApplicationBootstrap {
  private readonly logger = new Logger(SchedulerService.name);
  private readonly runningJobs = new Set<string>();
  private readonly timers = new Set<NodeJS.Timeout>();

  constructor(
    private readonly configPrisma: ConfigPrismaService,
    private readonly contentPrisma: ContentPrismaService,
    private readonly authPrisma: AuthPrismaService,
    private readonly publishPrisma: PublishPrismaService,
    private readonly interactionPrisma: InteractionPrismaService,
    private readonly mediaPrisma: MediaPrismaService,
    private readonly analyticsPrisma: AnalyticsPrismaService,
    private readonly versions: VersionService,
    private readonly audit: AuditService,
    private readonly analytics: AnalyticsService,
    private readonly operations: OperationLogService,
    private readonly jobRegistry: JobHandlerRegistry,
    private readonly outboxRegistry: OutboxHandlerRegistry,
  ) {}

  /** 启动恢复：RUNNING 任务回到 PENDING，并立即轮询一次 */
  async onApplicationBootstrap(): Promise<void> {
    await this.configPrisma.write(() =>
      this.configPrisma.scheduledJob.updateMany({ where: { status: 'RUNNING' }, data: { status: 'PENDING' } }),
    );
    await this.pollJobs();
    await this.pollOutbox();
    this.logger.log('调度器已启动');
  }

  /** 每 10 秒扫描到期任务 */
  @Interval(10_000)
  async pollJobs(): Promise<void> {
    const now = new Date();
    const jobs = await this.configPrisma.scheduledJob.findMany({
      where: { status: 'PENDING', runAt: { lte: now } },
      orderBy: { runAt: 'asc' },
      take: 20,
    });
    for (const job of jobs) {
      if (this.runningJobs.has(job.id)) continue;
      await this.executeJob(job.id);
    }

    // 对 10 秒内即将到期的任务设置精确定时器
    const upcoming = await this.configPrisma.scheduledJob.findMany({
      where: { status: 'PENDING', runAt: { gt: now, lte: new Date(now.getTime() + 10_000) } },
      take: 20,
    });
    for (const job of upcoming) {
      const delay = Math.max(0, job.runAt.getTime() - Date.now());
      const timer = setTimeout(() => {
        this.timers.delete(timer);
        void this.executeJob(job.id);
      }, delay);
      this.timers.add(timer);
    }
  }

  /** 每 5 秒投递 Outbox 事件（幂等 + 重试） */
  @Interval(5_000)
  async pollOutbox(): Promise<void> {
    const events = await this.contentPrisma.outboxEvent.findMany({
      where: { status: 'PENDING' },
      orderBy: { createdAt: 'asc' },
      take: 20,
    });
    for (const event of events) {
      const handlers = this.outboxRegistry.get(event.eventType);
      if (handlers.length === 0) {
        this.logger.warn(`Outbox 事件无消费者，标记投递：${event.eventType}`);
        await this.contentPrisma.write(() =>
          this.contentPrisma.outboxEvent.update({ where: { id: event.id }, data: { status: 'DELIVERED', deliveredAt: new Date() } }),
        );
        continue;
      }
      const processed = await this.contentPrisma.processedEvent.findUnique({ where: { id: event.id } });
      if (processed) {
        await this.contentPrisma.write(() =>
          this.contentPrisma.outboxEvent.update({ where: { id: event.id }, data: { status: 'DELIVERED', deliveredAt: new Date() } }),
        );
        continue;
      }
      try {
        const payload = JSON.parse(event.payload) as Record<string, unknown>;
        for (const handler of handlers) {
          await handler({ id: event.id, eventType: event.eventType, payload });
        }
        await this.contentPrisma.write(async () => {
          await this.contentPrisma.processedEvent.create({ data: { id: event.id, eventType: event.eventType } });
          await this.contentPrisma.outboxEvent.update({
            where: { id: event.id },
            data: { status: 'DELIVERED', deliveredAt: new Date() },
          });
        });
      } catch (error) {
        const retryCount = event.retryCount + 1;
        this.logger.error(`Outbox 投递失败 ${event.eventType}（第 ${retryCount} 次）：${(error as Error).message}`);
        await this.contentPrisma.write(() =>
          this.contentPrisma.outboxEvent.update({
            where: { id: event.id },
            data: { retryCount, status: retryCount >= 5 ? 'FAILED' : 'PENDING' },
          }),
        );
      }
    }
  }

  /** 每分钟检查审核超时并提醒 */
  @Interval(60_000)
  async auditTimeouts(): Promise<void> {
    await this.audit.handleTimeouts();
  }

  /** 每日 03:00 清理过期数据与历史版本 */
  @Cron('0 3 * * *')
  async dailyCleanup(): Promise<void> {
    const removedVersions = await this.versions.cleanup(20);
    const deadline = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const deletedContents = await this.contentPrisma.content.findMany({
      where: { deletedAt: { lt: deadline } },
      select: { id: true },
    });
    for (const content of deletedContents) {
      await this.contentPrisma.write(async () => {
        await this.contentPrisma.contentVersion.deleteMany({ where: { contentId: content.id } });
        await this.contentPrisma.contentTag.deleteMany({ where: { contentId: content.id } });
        await this.contentPrisma.auditTask.deleteMany({ where: { contentId: content.id } });
        await this.contentPrisma.auditRecord.deleteMany({ where: { contentId: content.id } });
        await this.contentPrisma.content.delete({ where: { id: content.id } });
      });
    }

    const logs = await this.operations.cleanup(180);
    const expiredTokens = await this.authPrisma.write(() =>
      this.authPrisma.refreshToken.deleteMany({ where: { expiresAt: { lt: new Date() } } }),
    );
    const oldRecords = await this.publishPrisma.write(() =>
      this.publishPrisma.publishRecord.deleteMany({
        where: { createdAt: { lt: new Date(Date.now() - 365 * 24 * 60 * 60 * 1000) } },
      }),
    );
    const oldNotifications = await this.interactionPrisma.write(() =>
      this.interactionPrisma.notification.deleteMany({
        where: { read: true, createdAt: { lt: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000) } },
      }),
    );
    const oldSessions = await this.mediaPrisma.uploadSession.findMany({
      where: { createdAt: { lt: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
    });
    for (const session of oldSessions) {
      await fs.rm(path.join(resolveRuntimePath('MEDIA_ROOT', 'data/media'), '.chunks', session.id), {
        recursive: true,
        force: true,
      });
      await this.mediaPrisma.write(() => this.mediaPrisma.uploadSession.delete({ where: { id: session.id } }));
    }
    const oldEvents = await this.analytics.cleanup(180);
    await this.analytics.aggregateProduction();

    this.logger.log(
      `每日清理完成：版本 ${removedVersions}、软删内容 ${deletedContents.length}、日志 ${logs}、Token ${expiredTokens.count}、发布记录 ${oldRecords.count}、通知 ${oldNotifications.count}、上传会话 ${oldSessions.length}、事件 ${oldEvents}`,
    );
  }

  /** 每 6 小时执行一次 SQLite 快照备份（VACUUM INTO） */
  @Cron('15 */6 * * *')
  async backup(): Promise<void> {
    const dir = ensureDir(
      path.join(resolveRuntimePath('BACKUP_DIR', 'data/backup'), new Date().toISOString().slice(0, 10)),
    );
    const databases: Array<[string, { $executeRawUnsafe: (sql: string, ...args: unknown[]) => Promise<number> }]> = [
      ['auth', this.authPrisma],
      ['content', this.contentPrisma],
      ['publish', this.publishPrisma],
      ['media', this.mediaPrisma],
      ['interaction', this.interactionPrisma],
      ['analytics', this.analyticsPrisma],
      ['config', this.configPrisma],
    ];
    for (const [name, client] of databases) {
      const target = path.join(dir, `${name}.db`);
      try {
        await fs.rm(target, { force: true });
        await client.$executeRawUnsafe(`VACUUM INTO '${target.replace(/'/g, "''")}'`);
      } catch (error) {
        this.logger.error(`备份 ${name} 失败：${(error as Error).message}`);
      }
    }
    this.logger.log(`数据库快照已写入 ${dir}`);
  }

  /**
   * 执行单个定时任务（含重试与超限置 FAILED）。
   * @param jobId 任务 id
   */
  private async executeJob(jobId: string): Promise<void> {
    if (this.runningJobs.has(jobId)) return;
    this.runningJobs.add(jobId);
    try {
      const job = await this.configPrisma.scheduledJob.findUnique({ where: { id: jobId } });
      if (!job || job.status !== 'PENDING') return;
      await this.configPrisma.write(() =>
        this.configPrisma.scheduledJob.update({ where: { id: jobId }, data: { status: 'RUNNING' } }),
      );
      const handler = this.jobRegistry.get(job.type);
      if (!handler) {
        throw new Error(`未注册的任务类型：${job.type}`);
      }
      await handler(JSON.parse(job.payload) as Record<string, unknown>, {
        id: job.id,
        type: job.type,
        payload: JSON.parse(job.payload) as Record<string, unknown>,
      });
      await this.configPrisma.write(() =>
        this.configPrisma.scheduledJob.update({ where: { id: jobId }, data: { status: 'DONE', lastError: null } }),
      );
    } catch (error) {
      const job = await this.configPrisma.scheduledJob.findUnique({ where: { id: jobId } });
      const retryCount = (job?.retryCount ?? 0) + 1;
      const failed = retryCount >= 5;
      await this.configPrisma.write(() =>
        this.configPrisma.scheduledJob.update({
          where: { id: jobId },
          data: {
            status: failed ? 'FAILED' : 'PENDING',
            retryCount,
            lastError: (error as Error).message,
            runAt: new Date(Date.now() + Math.min(600, 30 * retryCount) * 1000),
          },
        }),
      );
      this.logger.error(`定时任务失败 ${jobId}（第 ${retryCount} 次）：${(error as Error).message}`);
    } finally {
      this.runningJobs.delete(jobId);
    }
  }
}
