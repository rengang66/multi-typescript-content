import { Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { pageArgs, pageResult, type PageQuery } from '../../common/src';
import { AuthPrismaService } from './prisma/auth.prisma.service';

/** 操作日志写入参数 */
export interface OperationLogInput {
  userId: string;
  ip: string;
  action: string;
  targetType: string;
  targetId?: string;
  before?: unknown;
  after?: unknown;
  traceId: string;
}

/**
 * 操作日志上下文：controller 通过该函数显式提供 before 快照与目标 id。
 * @param req 请求对象
 * @param payload 上下文
 */
export function setLogContext(
  req: Request & { logBefore?: unknown; logTargetId?: string },
  payload: { before?: unknown; targetId?: string },
): void {
  if (payload.before !== undefined) req.logBefore = payload.before;
  if (payload.targetId !== undefined) req.logTargetId = payload.targetId;
}

/**
 * 操作日志服务：异步落库、分页查询与保留期清理。
 */
@Injectable()
export class OperationLogService {
  constructor(private readonly prisma: AuthPrismaService) {}

  /**
   * 记录一条操作日志（失败仅告警，不影响主请求）。
   * @param input 日志内容
   */
  async record(input: OperationLogInput): Promise<void> {
    try {
      await this.prisma.write(() =>
        this.prisma.operationLog.create({
          data: {
            userId: input.userId,
            ip: input.ip,
            action: input.action,
            targetType: input.targetType,
            targetId: input.targetId,
            before: input.before === undefined ? null : JSON.stringify(input.before),
            after: input.after === undefined ? null : JSON.stringify(input.after),
            traceId: input.traceId,
          },
        }),
      );
    } catch (error) {
      console.warn(`[operation-log] 写入失败：${(error as Error).message}`);
    }
  }

  /**
   * 分页查询操作日志。
   * @param query 过滤条件
   */
  async list(query: PageQuery & { action?: string; userId?: string }) {
    const where = {
      ...(query.action ? { action: { contains: query.action } } : {}),
      ...(query.userId ? { userId: query.userId } : {}),
    };
    const [list, total] = await Promise.all([
      this.prisma.operationLog.findMany({ where, orderBy: { createdAt: 'desc' }, ...pageArgs(query) }),
      this.prisma.operationLog.count({ where }),
    ]);
    return pageResult(list, total, query);
  }

  /**
   * 清理超过保留期的日志（默认 180 天）。
   * @param days 保留天数
   */
  async cleanup(days = 180): Promise<number> {
    const deadline = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const result = await this.prisma.write(() =>
      this.prisma.operationLog.deleteMany({ where: { createdAt: { lt: deadline } } }),
    );
    return result.count;
  }
}
