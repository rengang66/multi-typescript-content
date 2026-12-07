import { PageResult } from '../types';

/** 分页参数解析结果 */
export interface PageParams {
  page: number;
  pageSize: number;
  skip: number;
  take: number;
}

/**
 * 解析并约束分页参数：page 默认 1，pageSize 默认 10、最大 100。
 * @param page 页码（字符串或数字）
 * @param pageSize 每页条数（字符串或数字）
 */
export function parsePagination(page?: unknown, pageSize?: unknown): PageParams {
  const parsedPage = Math.max(1, Number.parseInt(String(page ?? '1'), 10) || 1);
  const rawSize = Number.parseInt(String(pageSize ?? '10'), 10) || 10;
  const parsedSize = Math.min(100, Math.max(1, rawSize));
  return {
    page: parsedPage,
    pageSize: parsedSize,
    skip: (parsedPage - 1) * parsedSize,
    take: parsedSize,
  };
}

/**
 * 组装统一分页响应。
 * @param total 总条数
 * @param list 当前页数据
 * @param params 分页参数
 */
export function buildPageResult<T>(total: number, list: T[], params: PageParams): PageResult<T> {
  return {
    page: params.page,
    pageSize: params.pageSize,
    total,
    list,
  };
}
