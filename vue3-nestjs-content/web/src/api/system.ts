import { download, get, post, put } from '@/utils/request';
import type { PageQuery, PageResult } from './types';

/** 系统配置列表 */
export function fetchConfigs(group?: string) {
  return get<Array<Record<string, any>>>('/configs', group ? { group } : undefined);
}

/** 批量更新系统配置 */
export function updateConfigs(items: Array<Record<string, unknown>>) {
  return put('/configs', { items });
}

/** 操作日志 */
export function fetchOperationLogs(params: PageQuery) {
  return get<PageResult<Record<string, any>>>('/operation-logs', params);
}

/** 导出操作日志 */
export function exportOperationLogs(params: Record<string, unknown>) {
  return download('/operation-logs/export', params, 'operation-logs.xlsx');
}

/** 通知消息 */
export function fetchNotifyMessages(page = 1, pageSize = 20) {
  return get<PageResult<Record<string, any>>>('/notify/messages', { page, pageSize });
}

/** 未读数量 */
export function fetchUnreadCount() {
  return get<{ count: number }>('/notify/messages/unread-count');
}

/** 标记已读 */
export function markNotifyRead(id: string) {
  return put(`/notify/messages/${id}/read`);
}

/** 权限列表与树 */
export function fetchPermissions() {
  return get<{ list: Array<Record<string, any>>; tree: Array<Record<string, any>> }>('/permissions');
}
