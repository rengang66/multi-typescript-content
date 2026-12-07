import { post } from '@/utils/request';

/** 埋点上报（公开接口） */
export function recordStatEvent(data: { contentId: string; type: string; count?: number }) {
  return post('/stats/events', data);
}
