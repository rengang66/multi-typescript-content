import { del, get, post, put } from '@/utils/request';

/** 站点列表 */
export function fetchSites() {
  return get<Array<Record<string, any>>>('/sites');
}

/** 新建站点 */
export function createSite(data: Record<string, unknown>) {
  return post('/sites', data);
}

/** 更新站点 */
export function updateSite(id: string, data: Record<string, unknown>) {
  return put(`/sites/${id}`, data);
}

/** 删除站点 */
export function deleteSite(id: string) {
  return del(`/sites/${id}`);
}

/** 推荐位列表 */
export function fetchRecommendSlots() {
  return get<Array<Record<string, any>>>('/recommend-slots');
}

/** 新建推荐位 */
export function createRecommendSlot(data: Record<string, unknown>) {
  return post('/recommend-slots', data);
}

/** 更新推荐位 */
export function updateRecommendSlot(id: string, data: Record<string, unknown>) {
  return put(`/recommend-slots/${id}`, data);
}

/** 删除推荐位 */
export function deleteRecommendSlot(id: string) {
  return del(`/recommend-slots/${id}`);
}

/** 保存推荐位条目 */
export function saveRecommendItems(id: string, contentIds: string[]) {
  return post(`/recommend-slots/${id}/items`, { contentIds });
}

/** 推荐位预览 */
export function previewRecommendSlot(id: string) {
  return get<Array<Record<string, any>>>(`/recommend-slots/${id}/preview`);
}
