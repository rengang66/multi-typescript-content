/** 通用分页结果 */
export interface PageResult<T> {
  page: number;
  pageSize: number;
  total: number;
  list: T[];
}

/** 通用分页查询参数 */
export interface PageQuery {
  page?: number;
  pageSize?: number;
  [key: string]: unknown;
}
