import { DataScope } from './constants/status';

/** 登录态用户（由 JwtStrategy 注入 request.user） */
export interface AuthUser {
  id: string;
  username: string;
  nickname?: string | null;
  status: string;
  roleCodes: string[];
  permissions: string[];
  dataScope: DataScope;
  siteIds: string[];
  categoryIds: string[];
}

/** JWT 载荷 */
export interface JwtPayload {
  sub: string;
  username: string;
  type: 'access' | 'refresh';
  jti?: string;
}

/** 统一分页结果 */
export interface PageResult<T> {
  page: number;
  pageSize: number;
  total: number;
  list: T[];
}

/** 批量操作结果 */
export interface BatchResult {
  success: string[];
  failed: Array<{ id: string; reason: string }>;
}
