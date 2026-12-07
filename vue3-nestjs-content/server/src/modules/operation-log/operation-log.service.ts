import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { parsePagination, buildPageResult } from '../../common/utils/pagination';

/** 写操作日志参数 */
export interface CreateLogInput {
  userId?: string | null;
  username?: string | null;
  ip?: string | null;
  action: string;
  target?: string | null;
  before?: string | null;
  after?: string | null;
}

/** 日志查询参数 */
export interface QueryLogInput {
  page?: unknown;
  pageSize?: unknown;
  keyword?: string;
  action?: string;
  start?: string;
  end?: string;
}

/**
 * 操作日志服务：统一落库、查询与导出。
 */
@Injectable()
export class OperationLogService {
  private readonly logger = new Logger(OperationLogService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * 写入操作日志（失败仅告警，不影响主流程）。
   * @param input 日志内容
   */
  async write(input: CreateLogInput): Promise<void> {
    try {
      await this.prisma.operationLog.create({
        data: {
          userId: input.userId ?? null,
          username: input.username ?? null,
          ip: input.ip ?? null,
          action: input.action,
          target: input.target ?? null,
          before: input.before ?? null,
          after: input.after ?? null,
        },
      });
    } catch (error) {
      this.logger.warn(`操作日志写入失败：${(error as Error).message}`);
    }
  }

  /**
   * 分页查询操作日志。
   * @param query 查询条件
   */
  async list(query: QueryLogInput) {
    const params = parsePagination(query.page, query.pageSize);
    const where: Record<string, unknown> = {};
    if (query.action) where.action = { contains: query.action };
    if (query.keyword) {
      where.OR = [
        { username: { contains: query.keyword } },
        { target: { contains: query.keyword } },
        { action: { contains: query.keyword } },
      ];
    }
    if (query.start || query.end) {
      const createdAt: Record<string, Date> = {};
      if (query.start) createdAt.gte = new Date(query.start);
      if (query.end) createdAt.lte = new Date(query.end);
      where.createdAt = createdAt;
    }
    const [total, list] = await this.prisma.$transaction([
      this.prisma.operationLog.count({ where }),
      this.prisma.operationLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: params.skip,
        take: params.take,
      }),
    ]);
    return buildPageResult(total, list, params);
  }

  /**
   * 查询导出用日志（最多 5000 条）。
   * @param query 查询条件
   */
  async findForExport(query: QueryLogInput) {
    const where: Record<string, unknown> = {};
    if (query.action) where.action = { contains: query.action };
    if (query.keyword) where.OR = [{ username: { contains: query.keyword } }, { target: { contains: query.keyword } }];
    return this.prisma.operationLog.findMany({ where, orderBy: { createdAt: 'desc' }, take: 5000 });
  }
}
