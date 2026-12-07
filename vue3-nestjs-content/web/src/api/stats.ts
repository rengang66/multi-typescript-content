import { download, get } from '@/utils/request';

/** 生产统计 */
export function fetchProductionStats(params?: Record<string, unknown>) {
  return get<Record<string, any>>('/stats/production', params);
}

/** 质量统计 */
export function fetchQualityStats(params?: Record<string, unknown>) {
  return get<Record<string, any>>('/stats/quality', params);
}

/** 运营统计 */
export function fetchOperationStats(params?: Record<string, unknown>) {
  return get<Record<string, any>>('/stats/operation', params);
}

/** 效率统计 */
export function fetchEfficiencyStats(params?: Record<string, unknown>) {
  return get<Record<string, any>>('/stats/efficiency', params);
}

/** 资源统计 */
export function fetchResourceStats() {
  return get<Record<string, any>>('/stats/resources');
}

/** 看板聚合 */
export function fetchDashboard(params?: Record<string, unknown>) {
  return get<Record<string, any>>('/stats/dashboard', params);
}

/** 导出统计 */
export function exportStats(params: Record<string, unknown>) {
  return download('/stats/export', params, 'stats.xlsx');
}
