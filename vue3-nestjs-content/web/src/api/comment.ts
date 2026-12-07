import { del, get, post, put } from '@/utils/request';
import type { PageQuery, PageResult } from './types';

/** 评论列表 */
export function fetchComments(params: PageQuery) {
  return get<PageResult<Record<string, any>>>('/comments', params);
}

/** 更新评论状态 */
export function updateCommentStatus(id: string, status: string) {
  return put(`/comments/${id}`, { status });
}

/** 回复评论 */
export function replyComment(id: string, body: string) {
  return post(`/comments/${id}/reply`, { body });
}

/** 屏蔽/删除评论 */
export function deleteComment(id: string) {
  return del(`/comments/${id}`);
}

/** 举报列表 */
export function fetchCommentReports(params: PageQuery) {
  return get<PageResult<Record<string, any>>>('/comments/reports', params);
}

/** 处理举报 */
export function handleCommentReport(id: string, status: string) {
  return put(`/comments/reports/${id}`, { status });
}
