import { Module } from '@nestjs/common';
import { ConfigController } from './config.controller';
import { ConfigPrismaService } from './prisma/config.prisma.service';
import { ScheduledJobService } from './scheduled-job.service';
import { SystemConfigService } from './system-config.service';

/**
 * 配置模块：系统配置 KV、AES 加密与热更新事件，并统一提供定时任务入队能力。
 */
@Module({
  controllers: [ConfigController],
  providers: [ConfigPrismaService, SystemConfigService, ScheduledJobService],
  exports: [ConfigPrismaService, SystemConfigService, ScheduledJobService],
})
export class ConfigModule {}
