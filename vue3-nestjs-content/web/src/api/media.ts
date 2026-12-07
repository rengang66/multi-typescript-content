import { del, get, post, put, upload } from '@/utils/request';
import type { PageQuery, PageResult } from './types';

/** 媒体列表 */
export function fetchMediaList(params: PageQuery) {
  return get<PageResult<Record<string, any>>>('/media', params);
}

/** 上传媒体 */
export function uploadMedia(file: File, folder?: string) {
  return upload<Record<string, any>>('/media/upload', file, folder ? { folder } : undefined);
}

/** 更新媒体 */
export function updateMedia(id: string, data: Record<string, unknown>) {
  return put(`/media/${id}`, data);
}

/** 删除媒体 */
export function deleteMedia(id: string) {
  return del(`/media/${id}`);
}

/** 媒体引用 */
export function fetchMediaRefs(id: string) {
  return get<Array<Record<string, any>>>(`/media/${id}/refs`);
}

/** 媒体用量统计 */
export function fetchMediaStats() {
  return get<Record<string, any>>('/media/stats');
}
