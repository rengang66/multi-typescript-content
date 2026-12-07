import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { SchedulerService } from './scheduler.service';
import { PublishModule } from '../modules/publish/publish.module';
import { AuditModule } from '../modules/audit/audit.module';

/** 定时任务模块：cron 只允许注册在此模块 */
@Module({
  imports: [ScheduleModule.forRoot(), PublishModule, AuditModule],
  providers: [SchedulerService],
})
export class SchedulerModule {}
