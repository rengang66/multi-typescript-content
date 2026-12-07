import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'fs';
import { join, resolve } from 'path';
import { PrismaService } from '../prisma/prisma.service';
import { PublishService } from '../modules/publish/publish.service';
import { AuditService } from '../modules/audit/audit.service';

/**
 * 定时任务：定时发布/重试/审核提醒/日志清理与数据库备份。
 * 所有任务幂等，cron 仅注册在此文件所在模块。
 */
@Injectable()
export class SchedulerService {
  private readonly logger = new Logger(SchedulerService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly publishService: PublishService,
    private readonly auditService: AuditService,
    private readonly config: ConfigService,
  ) {}

  /** 每分钟：执行到点的定时发布 */
  @Cron(CronExpression.EVERY_MINUTE)
  async handleScheduledPublish(): Promise<void> {
    try {
      const count = await this.publishService.publishScheduled();
      if (count > 0) this.logger.log(`定时发布完成：${count} 条`);
    } catch (error) {
      this.logger.error(`定时发布失败：${(error as Error).message}`);
    }
  }

  /** 每 5 分钟：发布失败重试（指数退避，最多 3 次） */
  @Cron('0 */5 * * * *')
  async handlePublishRetry(): Promise<void> {
    try {
      const count = await this.publishService.retryFailedRecords();
      if (count > 0) this.logger.log(`发布重试处理：${count} 条`);
    } catch (error) {
      this.logger.error(`发布重试失败：${(error as Error).message}`);
    }
  }

  /** 每 10 分钟：审核超时提醒（只提醒一次） */
  @Cron('0 */10 * * * *')
  async handleAuditTimeout(): Promise<void> {
    try {
      const count = await this.auditService.remindTimeoutTasks();
      if (count > 0) this.logger.log(`审核超时提醒：${count} 条`);
    } catch (error) {
      this.logger.error(`审核超时提醒失败：${(error as Error).message}`);
    }
  }

  /** 每天 02:00：日志清理、软删除物理清除、版本兜底裁剪与数据库备份 */
  @Cron('0 0 2 * * *')
  async handleDailyMaintenance(): Promise<void> {
    try {
      const logDeadline = new Date(Date.now() - 180 * 24 * 3600 * 1000);
      const logs = await this.prisma.operationLog.deleteMany({ where: { createdAt: { lt: logDeadline } } });

      const contentDeadline = new Date(Date.now() - 30 * 24 * 3600 * 1000);
      const contents = await this.prisma.content.deleteMany({ where: { deletedAt: { lt: contentDeadline } } });

      const mediaDeadline = new Date(Date.now() - 30 * 24 * 3600 * 1000);
      const media = await this.prisma.media.deleteMany({ where: { deletedAt: { lt: mediaDeadline } } });

      const backup = this.backupDatabase();
      this.logger.log(
        `每日维护完成：日志 ${logs.count} 条、内容 ${contents.count} 条、媒体 ${media.count} 条、备份 ${backup}`,
      );
    } catch (error) {
      this.logger.error(`每日维护失败：${(error as Error).message}`);
    }
  }

  /**
   * 备份 SQLite 数据库文件并按保留天数清理旧备份。
   */
  private backupDatabase(): string {
    const databaseUrl = process.env.DATABASE_URL ?? 'file:./dev.db';
    const relative = databaseUrl.replace(/^file:/, '');
    const dbPath = relative.startsWith('/') || /^[A-Za-z]:/.test(relative) ? relative : resolve(process.cwd(), 'prisma', relative);
    if (!existsSync(dbPath)) return '未找到数据库文件';

    const backupDir = resolve(process.cwd(), this.config.get<string>('backup.dir') ?? 'backups');
    if (!existsSync(backupDir)) mkdirSync(backupDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const target = join(backupDir, `cms-${stamp}.db`);
    copyFileSync(dbPath, target);

    const keepDays = this.config.get<number>('backup.keepDays') ?? 7;
    const deadline = Date.now() - keepDays * 24 * 3600 * 1000;
    readdirSync(backupDir)
      .filter((file) => file.startsWith('cms-') && file.endsWith('.db'))
      .forEach((file) => {
        const fullPath = join(backupDir, file);
        if (statSync(fullPath).mtimeMs < deadline) rmSync(fullPath, { force: true });
      });
    return target;
  }
}
