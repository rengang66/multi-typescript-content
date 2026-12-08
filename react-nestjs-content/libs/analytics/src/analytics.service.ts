import fs from 'node:fs/promises';
import path from 'node:path';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import ExcelJS from 'exceljs';
import {
  BusinessException,
  bizError,
  ensureDir,
  JobHandlerRegistry,
  OutboxHandlerRegistry,
  parseJson,
  resolveRuntimePath,
} from '../../common/src';
import { AnalyticsPrismaService } from './prisma/analytics.prisma.service';

/** 埋点事件 */
export interface TrackEvent {
  contentId: string;
  eventType: string;
  siteId?: string;
  channel?: string;
  occurredAt?: string;
  operatorId?: string;
  categoryId?: string;
  meta?: Record<string, unknown>;
}

/** 报表请求 */
export interface ReportRequest {
  type: 'CONTENT' | 'PRODUCTION' | 'EVENT';
  from: string;
  to: string;
  format?: 'XLSX' | 'CSV';
}

/** analytics 错误码（6xxxx 段） */
export const ANALYTICS_ERRORS = {
  BATCH_TOO_LARGE: 60001,
  REPORT_NOT_FOUND: 60002,
  RANGE_INVALID: 60003,
} as const;

/**
 * 分析服务：埋点写入、看板聚合、产量统计、Excel/CSV 报表与事件归档。
 */
@Injectable()
export class AnalyticsService implements OnModuleInit {
  private readonly logger = new Logger(AnalyticsService.name);

  constructor(
    private readonly prisma: AnalyticsPrismaService,
    private readonly outboxRegistry: OutboxHandlerRegistry,
    private readonly jobRegistry: JobHandlerRegistry,
  ) {}

  /** 注册 Outbox 消费端（内容状态变化 → 事件日志）与报表任务处理器 */
  onModuleInit(): void {
    const eventTypes = [
      'content.pending_audit',
      'content.auditing',
      'content.approved',
      'content.rejected',
      'content.published',
      'content.offline',
    ];
    for (const eventType of eventTypes) {
      this.outboxRegistry.register(eventType, async (message) => {
        await this.track([
          {
            contentId: String(message.payload.contentId ?? ''),
            eventType: eventType.replace('content.', 'CONTENT_').toUpperCase(),
            siteId: message.payload.siteId ? String(message.payload.siteId) : undefined,
            operatorId: message.payload.creatorId ? String(message.payload.creatorId) : undefined,
            categoryId: message.payload.categoryId ? String(message.payload.categoryId) : undefined,
            meta: { source: 'outbox', version: message.payload.version },
          },
        ]);
      });
    }
    this.jobRegistry.register('REPORT', async (payload) => {
      await this.createReport({
        type: String(payload.type ?? 'PRODUCTION') as ReportRequest['type'],
        from: String(payload.from ?? ''),
        to: String(payload.to ?? ''),
        format: (payload.format as 'XLSX' | 'CSV') ?? 'XLSX',
      });
    });
  }

  /**
   * 批量写入埋点（单批上限 500）。
   * @param events 事件列表
   */
  async track(events: TrackEvent[]) {
    if (!events.length) return { accepted: 0 };
    if (events.length > 500) {
      throw new BusinessException(ANALYTICS_ERRORS.BATCH_TOO_LARGE, 'error.analytics.batchTooLarge', 400, {
        limit: 500,
      });
    }
    await this.prisma.write(() =>
      this.prisma.eventLog.createMany({
        data: events.map((event) => ({
          contentId: event.contentId,
          eventType: event.eventType,
          siteId: event.siteId ?? null,
          channel: event.channel ?? null,
          operatorId: event.operatorId ?? null,
          categoryId: event.categoryId ?? null,
          meta: event.meta ? JSON.stringify(event.meta) : null,
          occurredAt: event.occurredAt ? new Date(event.occurredAt) : new Date(),
        })),
      }),
    );
    return { accepted: events.length };
  }

  /**
   * 看板数据：事件趋势、类型分布、产量与环比。
   * @param range 时间范围 7d/30d/90d
   */
  async dashboard(range: string) {
    const days = range === '90d' ? 90 : range === '30d' ? 30 : 7;
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const prevSince = new Date(Date.now() - days * 2 * 24 * 60 * 60 * 1000);

    const [current, previous, production] = await Promise.all([
      this.prisma.eventLog.findMany({ where: { occurredAt: { gte: since } }, take: 20000 }),
      this.prisma.eventLog.findMany({
        where: { occurredAt: { gte: prevSince, lt: since } },
        take: 20000,
      }),
      this.prisma.productionStat.findMany({
        where: { date: { gte: this.formatDate(since) } },
      }),
    ]);

    const trendMap = new Map<string, { date: string; events: number; publishes: number }>();
    for (const event of current) {
      const date = this.formatDate(event.occurredAt);
      const row = trendMap.get(date) ?? { date, events: 0, publishes: 0 };
      row.events += 1;
      if (event.eventType === 'CONTENT_PUBLISHED') row.publishes += 1;
      trendMap.set(date, row);
    }

    const distribution = new Map<string, number>();
    for (const event of current) {
      distribution.set(event.eventType, (distribution.get(event.eventType) ?? 0) + 1);
    }

    const sum = (list: typeof production, key: keyof (typeof production)[number]) =>
      list.reduce((total, row) => total + Number(row[key] ?? 0), 0);

    return {
      range,
      trend: Array.from(trendMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
      distribution: Array.from(distribution.entries()).map(([eventType, count]) => ({ eventType, count })),
      production: {
        publishCount: sum(production, 'publishCount'),
        auditCount: sum(production, 'auditCount'),
        approveCount: sum(production, 'approveCount'),
        rejectCount: sum(production, 'rejectCount'),
      },
      compare: {
        events: current.length,
        previousEvents: previous.length,
        growth: previous.length === 0 ? null : Number((((current.length - previous.length) / previous.length) * 100).toFixed(2)),
      },
    };
  }

  /**
   * 产量统计查询。
   * @param from 开始日期
   * @param to 结束日期
   */
  async production(from?: string, to?: string) {
    return this.prisma.productionStat.findMany({
      where: {
        ...(from ? { date: { gte: from } } : {}),
        ...(to ? { date: { lte: to } } : {}),
      },
      orderBy: { date: 'desc' },
      take: 500,
    });
  }

  /**
   * 生成报表文件（XLSX 或 CSV）。
   * @param request 报表参数
   */
  async createReport(request: ReportRequest) {
    const from = request.from || this.formatDate(new Date(Date.now() - 7 * 24 * 60 * 60 * 1000));
    const to = request.to || this.formatDate(new Date());
    if (Date.parse(from) > Date.parse(to)) {
      throw new BusinessException(ANALYTICS_ERRORS.RANGE_INVALID, 'error.analytics.rangeInvalid', 400);
    }
    const format = request.format ?? 'XLSX';
    const dir = ensureDir(resolveRuntimePath('REPORT_DIR', 'data/report'));
    const fileName = `report-${request.type.toLowerCase()}-${from}-${to}-${Date.now()}.${format.toLowerCase()}`;

    const rows = await this.collectRows(request.type, from, to);
    if (format === 'CSV') {
      const header = Object.keys(rows[0] ?? { empty: '' });
      const content = [header.join(','), ...rows.map((row) => header.map((key) => this.csvCell(row[key])).join(','))].join('\n');
      await fs.writeFile(path.join(dir, fileName), `\ufeff${content}`, 'utf8');
    } else {
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet(request.type);
      const header = Object.keys(rows[0] ?? { empty: '' });
      sheet.addRow(header);
      for (const row of rows) sheet.addRow(header.map((key) => row[key] ?? ''));
      sheet.getRow(1).font = { bold: true };
      await workbook.xlsx.writeFile(path.join(dir, fileName));
    }
    this.logger.log(`报表已生成：${fileName}（${rows.length} 行）`);
    return { name: fileName, rows: rows.length, url: `/api/v1/analytics/reports/${fileName}` };
  }

  /**
   * 解析报表绝对路径（防目录穿越）。
   * @param name 文件名
   */
  reportPath(name: string) {
    if (!/^[A-Za-z0-9._-]+\.(xlsx|csv)$/i.test(name)) {
      throw bizError.badRequest('error.analytics.reportNameInvalid');
    }
    return path.join(resolveRuntimePath('REPORT_DIR', 'data/report'), name);
  }

  /**
   * 按小时聚合事件到 DailyStat（由 scheduler 调用）。
   */
  async aggregateHourly(): Promise<number> {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const events = await this.prisma.eventLog.findMany({ where: { occurredAt: { gte: since } } });
    const buckets = new Map<string, { count: number; siteId: string | null; type: string }>();
    for (const event of events) {
      const key = `${this.formatDate(event.occurredAt)}|${event.siteId ?? 'ALL'}|${event.eventType}`;
      const bucket = buckets.get(key) ?? { count: 0, siteId: event.siteId, type: event.eventType };
      bucket.count += 1;
      buckets.set(key, bucket);
    }
    for (const [key, bucket] of buckets) {
      const [date, dimKey, eventType] = key.split('|');
      await this.prisma.write(() =>
        this.prisma.dailyStat.upsert({
          where: { date_dimension_dimKey: { date, dimension: 'site+event', dimKey } },
          create: {
            date,
            dimension: 'site+event',
            dimKey,
            metrics: JSON.stringify({ eventType, count: bucket.count }),
          },
          update: { metrics: JSON.stringify({ eventType, count: bucket.count }) },
        }),
      );
    }
    return buckets.size;
  }

  /**
   * 从 EventLog 聚合产量统计（由 scheduler 每日调用）。
   */
  async aggregateProduction(): Promise<number> {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const events = await this.prisma.eventLog.findMany({ where: { occurredAt: { gte: since } } });
    const buckets = new Map<string, { date: string; categoryId: string; editorId: string; publish: number; audit: number; approve: number; reject: number }>();
    for (const event of events) {
      const date = this.formatDate(event.occurredAt);
      const key = `${date}|${event.categoryId ?? ''}|${event.operatorId ?? ''}`;
      const row = buckets.get(key) ?? {
        date,
        categoryId: event.categoryId ?? '',
        editorId: event.operatorId ?? '',
        publish: 0,
        audit: 0,
        approve: 0,
        reject: 0,
      };
      if (event.eventType === 'CONTENT_PUBLISHED') row.publish += 1;
      if (event.eventType === 'CONTENT_PENDING_AUDIT') row.audit += 1;
      if (event.eventType === 'CONTENT_APPROVED') row.approve += 1;
      if (event.eventType === 'CONTENT_REJECTED') row.reject += 1;
      buckets.set(key, row);
    }
    for (const row of buckets.values()) {
      await this.prisma.write(() =>
        this.prisma.productionStat.upsert({
          where: {
            date_categoryId_editorId: {
              date: row.date,
              categoryId: row.categoryId,
              editorId: row.editorId,
            },
          },
          create: {
            date: row.date,
            categoryId: row.categoryId,
            editorId: row.editorId,
            publishCount: row.publish,
            auditCount: row.audit,
            approveCount: row.approve,
            rejectCount: row.reject,
          },
          update: {
            publishCount: row.publish,
            auditCount: row.audit,
            approveCount: row.approve,
            rejectCount: row.reject,
          },
        }),
      );
    }
    return buckets.size;
  }

  /**
   * 清理过期事件日志（默认 180 天）。
   * @param days 保留天数
   */
  async cleanup(days = 180): Promise<number> {
    const deadline = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const result = await this.prisma.write(() =>
      this.prisma.eventLog.deleteMany({ where: { occurredAt: { lt: deadline } } }),
    );
    return result.count;
  }

  /**
   * 汇总报表数据行。
   * @param type 报表类型
   * @param from 开始日期
   * @param to 结束日期
   */
  private async collectRows(
    type: ReportRequest['type'],
    from: string,
    to: string,
  ): Promise<Array<Record<string, unknown>>> {
    if (type === 'PRODUCTION') {
      const rows = await this.prisma.productionStat.findMany({
        where: { date: { gte: from, lte: to } },
        orderBy: { date: 'asc' },
      });
      return rows.map((row) => ({
        date: row.date,
        categoryId: row.categoryId ?? '',
        editorId: row.editorId ?? '',
        publishCount: row.publishCount,
        auditCount: row.auditCount,
        approveCount: row.approveCount,
        rejectCount: row.rejectCount,
      }));
    }
    const events = await this.prisma.eventLog.findMany({
      where: { occurredAt: { gte: new Date(`${from}T00:00:00`), lte: new Date(`${to}T23:59:59`) } },
      orderBy: { occurredAt: 'asc' },
      take: 10000,
    });
    if (type === 'EVENT') {
      return events.map((event) => ({
        occurredAt: event.occurredAt.toISOString(),
        eventType: event.eventType,
        contentId: event.contentId,
        siteId: event.siteId ?? '',
        channel: event.channel ?? '',
        categoryId: event.categoryId ?? '',
        meta: parseJson<Record<string, unknown>>(event.meta, {}),
      }));
    }
    const grouped = new Map<string, { contentId: string; events: number; lastEvent: string }>();
    for (const event of events) {
      const row = grouped.get(event.contentId) ?? { contentId: event.contentId, events: 0, lastEvent: '' };
      row.events += 1;
      row.lastEvent = event.eventType;
      grouped.set(event.contentId, row);
    }
    return Array.from(grouped.values());
  }

  /**
   * CSV 单元格转义。
   * @param value 值
   */
  private csvCell(value: unknown): string {
    const text = typeof value === 'object' ? JSON.stringify(value) : String(value ?? '');
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  }

  /**
   * 格式化为 YYYY-MM-DD。
   * @param date 日期
   */
  private formatDate(date: Date): string {
    return date.toISOString().slice(0, 10);
  }
}
