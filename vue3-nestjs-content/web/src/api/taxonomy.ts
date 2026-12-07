import { del, get, post, put } from '@/utils/request';
import type { PageQuery, PageResult } from './types';

/** 标签列表 */
export function fetchTags(params: PageQuery) {
  return get<PageResult<Record<string, any>>>('/tags', params);
}

/** 新建标签 */
export function createTag(data: Record<string, unknown>) {
  return post('/tags', data);
}

/** 更新标签 */
export function updateTag(id: string, data: Record<string, unknown>) {
  return put(`/tags/${id}`, data);
}

/** 删除标签 */
export function deleteTag(id: string) {
  return del(`/tags/${id}`);
}

/** 合并标签 */
export function mergeTags(sourceTagIds: string[], targetTagId: string) {
  return post('/tags/merge', { sourceTagIds, targetTagId });
}

/** 标签使用统计 */
export function fetchTagStats() {
  return get<Array<Record<string, any>>>('/tags/stats');
}

/** 分类树 */
export function fetchClassificationTree() {
  return get<Array<Record<string, any>>>('/classifications/tree');
}

/** 新建分类 */
export function createClassification(data: Record<string, unknown>) {
  return post('/classifications', data);
}

/** 更新分类 */
export function updateClassification(id: string, data: Record<string, unknown>) {
  return put(`/classifications/${id}`, data);
}

/** 删除分类 */
export function deleteClassification(id: string) {
  return del(`/classifications/${id}`);
}
