import { Module } from '@nestjs/common';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsService } from './analytics.service';
import { AnalyticsPrismaService } from './prisma/analytics.prisma.service';

/**
 * 分析模块：埋点、聚合看板、产量统计与报表导出。
 */
@Module({
  controllers: [AnalyticsController],
  providers: [AnalyticsPrismaService, AnalyticsService],
  exports: [AnalyticsPrismaService, AnalyticsService],
})
export class AnalyticsModule {}
