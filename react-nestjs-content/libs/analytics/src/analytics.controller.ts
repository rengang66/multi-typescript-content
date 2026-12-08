import { Body, Controller, Get, Param, Post, Query, Res, StreamableFile } from '@nestjs/common';
import { createReadStream } from 'node:fs';
import type { Response } from 'express';
import { z } from 'zod';
import { OperationLog, PERMISSIONS, RequirePermissions, zodPipe } from '../../common/src';
import { AnalyticsService } from './analytics.service';

const trackSchema = z.object({
  events: z
    .array(
      z.object({
        contentId: z.string().min(1),
        eventType: z.string().min(1),
        siteId: z.string().optional(),
        channel: z.string().optional(),
        operatorId: z.string().optional(),
        categoryId: z.string().optional(),
        occurredAt: z.string().optional(),
        meta: z.record(z.unknown()).optional(),
      }),
    )
    .min(1)
    .max(500),
});

const dashboardSchema = z.object({ range: z.enum(['7d', '30d', '90d']).default('7d') });
const productionSchema = z.object({ from: z.string().optional(), to: z.string().optional() });
const reportSchema = z.object({
  type: z.enum(['CONTENT', 'PRODUCTION', 'EVENT']),
  from: z.string().min(8),
  to: z.string().min(8),
  format: z.enum(['XLSX', 'CSV']).optional(),
});

/**
 * 分析接口：埋点、看板、产量与报表下载。
 */
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  /**
   * 批量写入埋点。
   * @param body 事件列表（≤500）
   */
  @Post('events')
  @RequirePermissions(PERMISSIONS.dashboardView)
  async track(@Body(zodPipe(trackSchema)) body: z.infer<typeof trackSchema>) {
    return this.analytics.track(body.events);
  }

  /**
   * 看板数据。
   * @param query 时间范围
   */
  @Get('dashboard')
  @RequirePermissions(PERMISSIONS.dashboardView)
  async dashboard(@Query(zodPipe(dashboardSchema)) query: z.infer<typeof dashboardSchema>) {
    return this.analytics.dashboard(query.range);
  }

  /**
   * 产量统计。
   * @param query 日期范围
   */
  @Get('production')
  @RequirePermissions(PERMISSIONS.dashboardView)
  async production(@Query(zodPipe(productionSchema)) query: z.infer<typeof productionSchema>) {
    return this.analytics.production(query.from, query.to);
  }

  /**
   * 生成报表。
   * @param body 报表参数
   */
  @Post('reports')
  @RequirePermissions(PERMISSIONS.reportExport)
  @OperationLog('analytics:report:create', 'Report')
  async createReport(@Body(zodPipe(reportSchema)) body: z.infer<typeof reportSchema>) {
    return this.analytics.createReport(body);
  }

  /**
   * 下载报表文件。
   * @param name 文件名
   * @param res 响应
   */
  @Get('reports/:name')
  @RequirePermissions(PERMISSIONS.reportExport)
  async download(@Param('name') name: string, @Res({ passthrough: true }) res: Response) {
    const filePath = this.analytics.reportPath(name);
    res.setHeader('Content-Type', name.endsWith('.csv') ? 'text/csv; charset=utf-8' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
    return new StreamableFile(createReadStream(filePath));
  }
}
