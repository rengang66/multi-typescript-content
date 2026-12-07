import { del, get, post, put } from '@/utils/request';
import type { PageQuery, PageResult } from './types';

/** 待审核列表 */
export function fetchPendingAudits(params: PageQuery) {
  return get<PageResult<Record<string, any>>>('/audits/pending', params);
}

/** 审核通过 */
export function passAudit(contentId: string, comment?: string) {
  return post(`/audits/${contentId}/pass`, { comment });
}

/** 审核驳回 */
export function rejectAudit(contentId: string, comment?: string) {
  return post(`/audits/${contentId}/reject`, { comment });
}

/** 审核记录 */
export function fetchAuditRecords(contentId: string) {
  return get<{ records: Array<Record<string, any>>; tasks: Array<Record<string, any>> }>(
    `/audits/${contentId}/records`,
  );
}

/** 审核流程列表 */
export function fetchAuditFlows() {
  return get<Array<Record<string, any>>>('/audit-flows');
}

/** 新建审核流程 */
export function createAuditFlow(data: Record<string, unknown>) {
  return post('/audit-flows', data);
}

/** 更新审核流程 */
export function updateAuditFlow(id: string, data: Record<string, unknown>) {
  return put(`/audit-flows/${id}`, data);
}

/** 删除审核流程 */
export function deleteAuditFlow(id: string) {
  return del(`/audit-flows/${id}`);
}

/** 敏感词列表 */
export function fetchSensitiveWords(params: PageQuery) {
  return get<PageResult<Record<string, any>>>('/sensitive-words', params);
}

/** 新建敏感词 */
export function createSensitiveWord(data: Record<string, unknown>) {
  return post('/sensitive-words', data);
}

/** 更新敏感词 */
export function updateSensitiveWord(id: string, data: Record<string, unknown>) {
  return put(`/sensitive-words/${id}`, data);
}

/** 删除敏感词 */
export function deleteSensitiveWord(id: string) {
  return del(`/sensitive-words/${id}`);
}

/** 批量导入敏感词 */
export function importSensitiveWords(words: string[], level = 'NORMAL') {
  return post('/sensitive-words/import', { words, level });
}

/** 文本敏感词检查 */
export function checkSensitiveText(text: string) {
  return post<Array<Record<string, any>>>('/sensitive-words/check', { text });
}
