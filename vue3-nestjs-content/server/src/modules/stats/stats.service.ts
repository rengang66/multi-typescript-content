import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as ExcelJS from 'exceljs';
import dayjs from 'dayjs';
import { PrismaService } from '../../prisma/prisma.service';
import {
  AUDIT_RESULT,
  AUDIT_TASK_STATUS,
  CHANNEL_LABELS,
  CONTENT_STATUS,
  CONTENT_STATUS_LABELS,
  MEDIA_TYPE,
} from '../../common/constants/status';
import { METRIC_EVENT_TYPE, MetricEventType, RecordEventDto, StatsRangeDto } from './dto/stats.dto';

/** 解析后的时间范围 */
interface ResolvedRange {
  /** 起始时间（当天 00:00:00） */
  start: Date;
  /** 结束时间（当天 23:59:59.999） */
  end: Date;
  /** 覆盖天数（含首尾） */
  days: number;
}

/** 按天趋势项 */
interface DailyTrendItem {
  date: string;
  count: number;
}

/** 一小时毫秒数 */
const HOUR_MS = 3600 * 1000;

/** 默认统计天数 */
const DEFAULT_RANGE_DAYS = 30;

/**
 * 统计分析服务：内容生产、质量、运营、效率、资源、看板与 Excel 导出。
 */
@Injectable()
export class StatsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 解析统计时间范围，缺省为近 N 天（默认 30 天）。
   * @param start 起始时间（ISO 字符串，可选）
   * @param end 结束时间（ISO 字符串，可选）
   * @param defaultDays 缺省天数
   */
  private resolveRange(start?: string, end?: string, defaultDays = DEFAULT_RANGE_DAYS): ResolvedRange {
    const endDay = end ? dayjs(end) : dayjs();
    const startDay = start ? dayjs(start) : endDay.subtract(defaultDays - 1, 'day');
    if (!startDay.isValid() || !endDay.isValid()) throw new BadRequestException('统计时间范围格式不正确');
    if (startDay.isAfter(endDay)) throw new BadRequestException('开始时间不能晚于结束时间');
    const startOfDay = startDay.startOf('day');
    const endOfDay = endDay.endOf('day');
    return {
      start: startOfDay.toDate(),
      end: endOfDay.toDate(),
      days: endOfDay.startOf('day').diff(startOfDay, 'day') + 1,
    };
  }

  /**
   * 生成按天统计的日期键（YYYY-MM-DD）。
   * @param range 时间范围
   */
  private buildDailyKeys(range: ResolvedRange): string[] {
    const keys: string[] = [];
    for (let index = 0; index < range.days; index += 1) {
      keys.push(dayjs(range.start).add(index, 'day').format('YYYY-MM-DD'));
    }
    return keys;
  }

  /**
   * 把日期列表聚合为按天计数。
   * @param dates 日期列表
   */
  private countByDay(dates: Date[]): Map<string, number> {
    const counter = new Map<string, number>();
    dates.forEach((date) => {
      const key = dayjs(date).format('YYYY-MM-DD');
      counter.set(key, (counter.get(key) ?? 0) + 1);
    });
    return counter;
  }

  /**
   * 把按天计数映射为趋势数组。
   * @param keys 日期键列表
   * @param counter 计数映射
   */
  private toTrend(keys: string[], counter: Map<string, number>): DailyTrendItem[] {
    return keys.map((date) => ({ date, count: counter.get(date) ?? 0 }));
  }

  /**
   * 按浏览量汇总 Top 内容。
   * @param where 指标过滤条件
   * @param limit 条数上限
   */
  private async topContents(where: Prisma.ContentMetricWhereInput, limit = 10) {
    const groups = await this.prisma.contentMetric.groupBy({
      by: ['contentId'],
      where,
      _sum: { views: true, likes: true, comments: true, shares: true },
      orderBy: { _sum: { views: 'desc' } },
      take: limit,
    });
    if (!groups.length) return [];
    const contents = await this.prisma.content.findMany({
      where: { id: { in: groups.map((group) => group.contentId) } },
      select: { id: true, title: true, status: true },
    });
    const contentMap = new Map<string, { id: string; title: string; status: string }>(
      contents.map((content) => [content.id, content]),
    );
    return groups.map((group) => ({
      contentId: group.contentId,
      title: contentMap.get(group.contentId)?.title ?? '未知内容',
      status: contentMap.get(group.contentId)?.status ?? '',
      views: group._sum.views ?? 0,
      likes: group._sum.likes ?? 0,
      comments: group._sum.comments ?? 0,
      shares: group._sum.shares ?? 0,
    }));
  }

  /**
   * 生产统计：状态分布、栏目分布与按天新增趋势。
   * @param query 时间范围
   */
  async production(query: StatsRangeDto) {
    const range = this.resolveRange(query.start, query.end);
    const where: Prisma.ContentWhereInput = { deletedAt: null, createdAt: { gte: range.start, lte: range.end } };
    const [statusGroups, categoryGroups, createdRows] = await Promise.all([
      this.prisma.content.groupBy({ by: ['status'], where, _count: { _all: true } }),
      this.prisma.content.groupBy({ by: ['categoryId'], where, _count: { _all: true } }),
      this.prisma.content.findMany({ where, select: { createdAt: true } }),
    ]);

    const categoryIds = categoryGroups.map((group) => group.categoryId);
    const categories = categoryIds.length
      ? await this.prisma.category.findMany({ where: { id: { in: categoryIds } }, select: { id: true, name: true } })
      : [];
    const categoryNameMap = new Map<string, string>(categories.map((category) => [category.id, category.name]));

    const keys = this.buildDailyKeys(range);
    const counter = this.countByDay(createdRows.map((row) => row.createdAt));

    return {
      range: { start: range.start, end: range.end },
      total: statusGroups.reduce((sum, group) => sum + group._count._all, 0),
      byStatus: statusGroups.map((group) => ({
        status: group.status,
        label: CONTENT_STATUS_LABELS[group.status] ?? group.status,
        count: group._count._all,
      })),
      byCategory: categoryGroups
        .map((group) => ({
          categoryId: group.categoryId,
          categoryName: categoryNameMap.get(group.categoryId) ?? '未知栏目',
          count: group._count._all,
        }))
        .sort((left, right) => right.count - left.count),
      trend: this.toTrend(keys, counter),
    };
  }

  /**
   * 质量统计：驳回率、平均审核时长、平均发布耗时。
   * @param query 时间范围
   */
  async quality(query: StatsRangeDto) {
    const range = this.resolveRange(query.start, query.end);
    const auditedStatuses = [CONTENT_STATUS.APPROVED, CONTENT_STATUS.PUBLISHED, CONTENT_STATUS.REJECTED];

    const [statusGroups, recordGroups, publishedRows] = await Promise.all([
      this.prisma.content.groupBy({
        by: ['status'],
        where: { deletedAt: null, createdAt: { gte: range.start, lte: range.end }, status: { in: auditedStatuses } },
        _count: { _all: true },
      }),
      this.prisma.auditRecord.groupBy({
        by: ['contentId'],
        where: { createdAt: { gte: range.start, lte: range.end } },
        _min: { createdAt: true },
        _max: { createdAt: true },
      }),
      this.prisma.content.findMany({
        where: { deletedAt: null, publishedAt: { gte: range.start, lte: range.end } },
        select: { createdAt: true, publishedAt: true },
      }),
    ]);

    const statusCountMap = new Map<string, number>(
      statusGroups.map((group) => [group.status, group._count._all]),
    );
    const approvedCount = (statusCountMap.get(CONTENT_STATUS.APPROVED) ?? 0) + (statusCountMap.get(CONTENT_STATUS.PUBLISHED) ?? 0);
    const rejectedCount = statusCountMap.get(CONTENT_STATUS.REJECTED) ?? 0;
    const auditedTotal = approvedCount + rejectedCount;

    const auditDurations = recordGroups
      .filter((group) => group._min.createdAt && group._max.createdAt)
      .map((group) => (group._max.createdAt as Date).getTime() - (group._min.createdAt as Date).getTime())
      .filter((duration) => duration > 0)
      .map((duration) => duration / HOUR_MS);

    const publishDurations = publishedRows
      .filter((row) => row.publishedAt)
      .map((row) => ((row.publishedAt as Date).getTime() - row.createdAt.getTime()) / HOUR_MS)
      .filter((hours) => hours >= 0);

    return {
      range: { start: range.start, end: range.end },
      approvedCount,
      rejectedCount,
      rejectedRate: auditedTotal ? Number(((rejectedCount / auditedTotal) * 100).toFixed(2)) : 0,
      avgAuditHours: auditDurations.length
        ? Number((auditDurations.reduce((sum, item) => sum + item, 0) / auditDurations.length).toFixed(2))
        : 0,
      auditSampleCount: auditDurations.length,
      avgPublishHours: publishDurations.length
        ? Number((publishDurations.reduce((sum, item) => sum + item, 0) / publishDurations.length).toFixed(2))
        : 0,
      publishSampleCount: publishDurations.length,
    };
  }

  /**
   * 运营统计：浏览量/点赞/评论/分享汇总、按天趋势与 Top10 内容。
   * @param query 时间范围
   */
  async operation(query: StatsRangeDto) {
    const range = this.resolveRange(query.start, query.end);
    const where: Prisma.ContentMetricWhereInput = { date: { gte: range.start, lte: range.end } };
    const [summary, rows, topContents] = await Promise.all([
      this.prisma.contentMetric.aggregate({
        where,
        _sum: { views: true, likes: true, comments: true, shares: true },
        _count: { _all: true },
      }),
      this.prisma.contentMetric.findMany({
        where,
        select: { date: true, views: true, likes: true, comments: true, shares: true },
      }),
      this.topContents(where, 10),
    ]);

    const keys = this.buildDailyKeys(range);
    const daily = new Map<string, { views: number; likes: number; comments: number; shares: number }>();
    keys.forEach((key) => daily.set(key, { views: 0, likes: 0, comments: 0, shares: 0 }));
    rows.forEach((row) => {
      const key = dayjs(row.date).format('YYYY-MM-DD');
      const item = daily.get(key) ?? { views: 0, likes: 0, comments: 0, shares: 0 };
      item.views += row.views;
      item.likes += row.likes;
      item.comments += row.comments;
      item.shares += row.shares;
      daily.set(key, item);
    });

    const views = summary._sum.views ?? 0;
    const likes = summary._sum.likes ?? 0;
    const comments = summary._sum.comments ?? 0;
    const shares = summary._sum.shares ?? 0;

    return {
      range: { start: range.start, end: range.end },
      summary: { views, likes, comments, shares, total: views + likes + comments + shares, metricDays: summary._count._all },
      trend: keys.map((date) => ({ date, ...(daily.get(date) as { views: number; likes: number; comments: number; shares: number }) })),
      topContents,
    };
  }

  /**
   * 效率统计：待审数量、超时未审数量与审核通过率。
   * @param query 时间范围
   */
  async efficiency(query: StatsRangeDto) {
    const range = this.resolveRange(query.start, query.end);
    const now = new Date();
    const [pendingCount, overdueCount, totalTasks, resultGroups] = await Promise.all([
      this.prisma.auditTask.count({ where: { status: AUDIT_TASK_STATUS.PENDING } }),
      this.prisma.auditTask.count({ where: { status: AUDIT_TASK_STATUS.PENDING, timeoutAt: { lt: now } } }),
      this.prisma.auditTask.count({ where: { createdAt: { gte: range.start, lte: range.end } } }),
      this.prisma.auditRecord.groupBy({
        by: ['result'],
        where: { createdAt: { gte: range.start, lte: range.end } },
        _count: { _all: true },
      }),
    ]);

    const passCount = resultGroups.find((group) => group.result === AUDIT_RESULT.PASS)?._count._all ?? 0;
    const rejectCount = resultGroups.find((group) => group.result === AUDIT_RESULT.REJECT)?._count._all ?? 0;
    const handledTotal = passCount + rejectCount;

    return {
      range: { start: range.start, end: range.end },
      pendingCount,
      overdueCount,
      totalTasks,
      passCount,
      rejectCount,
      // 通过率 = 通过数 / (通过数 + 驳回数)，百分比保留两位小数
      passRate: handledTotal ? Number(((passCount / handledTotal) * 100).toFixed(2)) : 0,
    };
  }

  /**
   * 资源统计：媒体文件按类型汇总数量与字节数。
   */
  async resources() {
    const where: Prisma.MediaWhereInput = { deletedAt: null };
    const [typeGroups, summary] = await Promise.all([
      this.prisma.media.groupBy({ by: ['type'], where, _count: { _all: true }, _sum: { size: true } }),
      this.prisma.media.aggregate({ where, _count: { _all: true }, _sum: { size: true } }),
    ]);

    return {
      totalCount: summary._count._all,
      totalBytes: summary._sum.size ?? 0,
      byType: Object.values(MEDIA_TYPE).map((type) => {
        const group = typeGroups.find((item) => item.type === type);
        return { type, count: group?._count._all ?? 0, bytes: group?._sum.size ?? 0 };
      }),
    };
  }

  /**
   * 看板聚合：卡片指标、趋势、状态分布、Top 内容与渠道分布。
   * @param query 时间范围
   */
  async dashboard(query: StatsRangeDto) {
    const range = this.resolveRange(query.start, query.end);
    const baseWhere: Prisma.ContentWhereInput = { deletedAt: null };
    // 本周新增按「近 7 天」口径统计
    const weekStart = dayjs().startOf('day').subtract(6, 'day').toDate();

    const [
      contentTotal,
      publishedCount,
      pendingAuditCount,
      weeklyNew,
      statusGroups,
      createdRows,
      publishedRows,
      topContents,
      channelGroups,
    ] = await Promise.all([
      this.prisma.content.count({ where: baseWhere }),
      this.prisma.content.count({ where: { ...baseWhere, status: CONTENT_STATUS.PUBLISHED } }),
      this.prisma.content.count({
        where: { ...baseWhere, status: { in: [CONTENT_STATUS.PENDING, CONTENT_STATUS.AUDITING] } },
      }),
      this.prisma.content.count({ where: { ...baseWhere, createdAt: { gte: weekStart } } }),
      this.prisma.content.groupBy({ by: ['status'], where: baseWhere, _count: { _all: true } }),
      this.prisma.content.findMany({
        where: { ...baseWhere, createdAt: { gte: range.start, lte: range.end } },
        select: { createdAt: true },
      }),
      this.prisma.content.findMany({
        where: { ...baseWhere, publishedAt: { gte: range.start, lte: range.end } },
        select: { publishedAt: true },
      }),
      this.topContents({ date: { gte: range.start, lte: range.end } }, 10),
      this.prisma.publishRecord.groupBy({
        by: ['channel'],
        where: { createdAt: { gte: range.start, lte: range.end } },
        _count: { _all: true },
      }),
    ]);

    const keys = this.buildDailyKeys(range);
    const createdCounter = this.countByDay(createdRows.map((row) => row.createdAt));
    const publishedCounter = this.countByDay(
      publishedRows.map((row) => row.publishedAt).filter((date): date is Date => Boolean(date)),
    );

    return {
      range: { start: range.start, end: range.end },
      cards: { contentTotal, publishedCount, pendingAuditCount, weeklyNew },
      trend: keys.map((date) => ({
        date,
        created: createdCounter.get(date) ?? 0,
        published: publishedCounter.get(date) ?? 0,
      })),
      statusDistribution: statusGroups.map((group) => ({
        status: group.status,
        label: CONTENT_STATUS_LABELS[group.status] ?? group.status,
        count: group._count._all,
      })),
      topContents,
      channelDistribution: channelGroups.map((group) => ({
        channel: group.channel,
        label: CHANNEL_LABELS[group.channel] ?? group.channel,
        count: group._count._all,
      })),
    };
  }

  /**
   * 运营埋点上报：按天归一化后累加 ContentMetric 指标。
   * @param dto 埋点入参
   */
  async recordEvent(dto: RecordEventDto) {
    const exists = await this.prisma.content.count({ where: { id: dto.contentId, deletedAt: null } });
    if (!exists) throw new NotFoundException('内容不存在');

    const count = dto.count ?? 1;
    const date = dayjs().startOf('day').toDate();
    const type: MetricEventType = dto.type;

    const update: Prisma.ContentMetricUpdateInput =
      type === METRIC_EVENT_TYPE.VIEW
        ? { views: { increment: count } }
        : type === METRIC_EVENT_TYPE.LIKE
          ? { likes: { increment: count } }
          : type === METRIC_EVENT_TYPE.COMMENT
            ? { comments: { increment: count } }
            : { shares: { increment: count } };

    const metric = await this.prisma.contentMetric.upsert({
      where: { contentId_date: { contentId: dto.contentId, date } },
      create: {
        contentId: dto.contentId,
        date,
        views: type === METRIC_EVENT_TYPE.VIEW ? count : 0,
        likes: type === METRIC_EVENT_TYPE.LIKE ? count : 0,
        comments: type === METRIC_EVENT_TYPE.COMMENT ? count : 0,
        shares: type === METRIC_EVENT_TYPE.SHARE ? count : 0,
      },
      update,
    });

    return {
      contentId: metric.contentId,
      date: metric.date,
      views: metric.views,
      likes: metric.likes,
      comments: metric.comments,
      shares: metric.shares,
    };
  }

  /**
   * 导出统计数据为 xlsx（生产/运营/质量效率多工作表）。
   * @param query 时间范围
   */
  async exportExcel(query: StatsRangeDto): Promise<Buffer> {
    const [production, operation, quality, efficiency] = await Promise.all([
      this.production(query),
      this.operation(query),
      this.quality(query),
      this.efficiency(query),
    ]);

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'vue3-nestjs-content';
    workbook.created = new Date();

    this.addPairSheet(
      workbook,
      '生产-状态分布',
      ['状态', '数量'],
      production.byStatus.map((item) => [item.label, item.count]),
    );
    this.addPairSheet(
      workbook,
      '生产-栏目分布',
      ['栏目', '数量'],
      production.byCategory.map((item) => [item.categoryName, item.count]),
    );
    this.addPairSheet(
      workbook,
      '生产-新增趋势',
      ['日期', '新增数'],
      production.trend.map((item) => [item.date, item.count]),
    );
    this.addPairSheet(
      workbook,
      '运营-概览',
      ['指标', '数值'],
      [
        ['浏览量', operation.summary.views],
        ['点赞数', operation.summary.likes],
        ['评论数', operation.summary.comments],
        ['分享数', operation.summary.shares],
        ['合计', operation.summary.total],
      ],
    );
    this.addPairSheet(
      workbook,
      '运营-Top10',
      ['内容标题', '浏览量'],
      operation.topContents.map((item) => [item.title, item.views]),
    );
    this.addPairSheet(
      workbook,
      '质量与效率',
      ['指标', '数值'],
      [
        ['驳回率(%)', quality.rejectedRate],
        ['平均审核时长(小时)', quality.avgAuditHours],
        ['平均发布耗时(小时)', quality.avgPublishHours],
        ['待审任务数', efficiency.pendingCount],
        ['超时未审数', efficiency.overdueCount],
        ['审核通过率(%)', efficiency.passRate],
      ],
    );

    const buffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(buffer as unknown as ArrayBuffer);
  }

  /**
   * 添加「名称-数值」两列的工作表。
   * @param workbook 工作簿
   * @param sheetName 工作表名
   * @param header 表头（名称列、数值列）
   * @param rows 数据行
   */
  private addPairSheet(
    workbook: ExcelJS.Workbook,
    sheetName: string,
    header: [string, string],
    rows: Array<[string, number | string]>,
  ): void {
    const sheet = workbook.addWorksheet(sheetName);
    sheet.columns = [
      { header: header[0], key: 'label', width: 30 },
      { header: header[1], key: 'value', width: 18 },
    ];
    rows.forEach(([label, value]) => sheet.addRow({ label, value }));
  }
}
