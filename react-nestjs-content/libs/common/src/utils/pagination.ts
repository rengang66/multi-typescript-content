import { z } from 'zod';
import type { PageResult } from '../types';

/** 通用分页查询参数 */
export const pageQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type PageQuery = z.infer<typeof pageQuerySchema>;

/**
 * 生成 Prisma 分页参数。
 * @param query 分页参数
 */
export function pageArgs(query: PageQuery): { skip: number; take: number } {
  return { skip: (query.page - 1) * query.pageSize, take: query.pageSize };
}

/**
 * 组装分页结果。
 * @param list 当前页数据
 * @param total 总数
 * @param query 分页参数
 */
export function pageResult<T>(list: T[], total: number, query: PageQuery): PageResult<T> {
  return { list, total, page: query.page, pageSize: query.pageSize };
}

/**
 * 把任意 truthy 查询参数解析为布尔值。
 * @param value 原始值
 */
export function parseBoolean(value: unknown): boolean | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  return value === true || value === 'true' || value === '1';
}
