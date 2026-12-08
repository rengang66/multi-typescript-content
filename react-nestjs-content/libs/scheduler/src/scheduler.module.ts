import { Module } from '@nestjs/common';
import { AuthModule } from '../../auth/src';
import { ConfigModule } from '../../config/src';
import { ContentModule } from '../../content/src';
import { PublishModule } from '../../publish/src';
import { InteractionModule } from '../../interaction/src';
import { MediaModule } from '../../media/src';
import { AnalyticsModule } from '../../analytics/src';
import { ScheduledJobController } from './scheduled-job.controller';
import { SchedulerService } from './scheduler.service';

/**
 * 调度模块：统一消费定时任务与 Outbox，并负责清理与备份。
 */
@Module({
  imports: [
    AuthModule,
    ConfigModule,
    ContentModule,
    PublishModule,
    InteractionModule,
    MediaModule,
    AnalyticsModule,
  ],
  controllers: [ScheduledJobController],
  providers: [SchedulerService],
})
export class SchedulerModule {}
