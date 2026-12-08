/** 数据权限范围：ALL 全部 / SITE 站点 / CATEGORY 栏目 / SELF 仅本人 */
export type DataScopeKind = 'ALL' | 'SITE' | 'CATEGORY' | 'SELF';

/** 认证后的请求用户（由 JwtStrategy 注入） */
export interface AuthUser {
  id: string;
  username: string;
  realName?: string | null;
  locale: string;
  roles: string[];
  permissions: string[];
  dataScope: DataScopeKind;
  scopeValue: string[];
}

/** 统一响应包络 */
export interface ApiEnvelope<T = unknown> {
  code: number;
  messageKey: string;
  data: T;
  traceId: string;
}

/** 分页结果 */
export interface PageResult<T> {
  list: T[];
  total: number;
  page: number;
  pageSize: number;
}

/** 跨模块 Outbox 事件 */
export interface OutboxMessage {
  id: string;
  eventType: string;
  payload: Record<string, unknown>;
}

/** 定时任务（scheduler 分发时的最小上下文） */
export interface ScheduledJobContext {
  id: string;
  type: string;
  payload: Record<string, unknown>;
}
