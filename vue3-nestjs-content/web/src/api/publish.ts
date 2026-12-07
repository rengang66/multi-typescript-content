import { get, post, put } from '@/utils/request';
import type { PageQuery, PageResult } from './types';

/** 发布内容 */
export function publishContent(data: Record<string, unknown>) {
  return post('/publishes', data);
}

/** 下线内容 */
export function offlineContent(contentId: string) {
  return post(`/publishes/${contentId}/offline`);
}

/** 发布记录 */
export function fetchPublishRecords(params: PageQuery) {
  return get<PageResult<Record<string, any>>>('/publish-records', params);
}

/** 重试发布 */
export function retryPublish(recordId: string) {
  return post(`/publish-records/${recordId}/retry`);
}

/** 渠道列表 */
export function fetchChannels() {
  return get<Array<Record<string, any>>>('/channels');
}

/** 更新渠道 */
export function updateChannel(code: string, data: Record<string, unknown>) {
  return put(`/channels/${code}`, data);
}
