import { del, download, get, post, put, upload } from '@/utils/request';
import type { PageQuery, PageResult } from './types';

/** 内容列表 */
export function fetchContents(params: PageQuery) {
  return get<PageResult<Record<string, any>>>('/contents', params);
}

/** 内容详情 */
export function fetchContent(id: string) {
  return get<Record<string, any>>(`/contents/${id}`);
}

/** 新建内容 */
export function createContent(data: Record<string, unknown>) {
  return post('/contents', data);
}

/** 更新内容 */
export function updateContent(id: string, data: Record<string, unknown>) {
  return put(`/contents/${id}`, data);
}

/** 删除内容 */
export function deleteContent(id: string) {
  return del(`/contents/${id}`);
}

/** 复制内容 */
export function copyContent(id: string) {
  return post(`/contents/${id}/copy`);
}

/** 批量操作 */
export function batchContents(action: string, ids: string[]) {
  return post<{ success: string[]; failed: Array<{ id: string; reason: string }> }>('/contents/batch', { action, ids });
}

/** 提交审核 */
export function submitContent(id: string) {
  return post(`/contents/${id}/submit`);
}

/** 自动保存 */
export function autosaveContent(id: string, data: Record<string, unknown>) {
  return put(`/contents/${id}/autosave`, data);
}

/** 预览数据 */
export function fetchPreview(id: string, device: 'pc' | 'mobile') {
  return get<Record<string, any>>(`/contents/${id}/preview`, { device });
}

/** 敏感词检查 */
export function checkSensitive(text: string) {
  return post<Array<{ word: string; index: number; level: string }>>('/contents/check-sensitive', { text });
}

/** 导入 Excel */
export function importContents(file: File, modelId: string, categoryId: string) {
  return upload('/contents/import', file, { modelId, categoryId });
}

/** 导入 Word */
export function importWord(file: File, categoryId: string) {
  return upload('/contents/import-word', file, { categoryId });
}

/** 下载导入模板 */
export function downloadImportTemplate(modelId: string) {
  return download('/contents/import-template', { modelId }, 'content-template.xlsx');
}

/** 导出内容 */
export function exportContents(params: Record<string, unknown>) {
  return download('/contents/export', params, 'contents.xlsx');
}

/** 版本列表 */
export function fetchVersions(contentId: string) {
  return get<Array<Record<string, any>>>(`/contents/${contentId}/versions`);
}

/** 版本差异 */
export function diffVersions(contentId: string, from: number, to: number) {
  return get<{ changes: Array<{ field: string; before: unknown; after: unknown }> }>(
    `/contents/${contentId}/versions/diff`,
    { from, to },
  );
}

/** 回滚版本 */
export function rollbackVersion(contentId: string, version: number) {
  return post(`/contents/${contentId}/versions/${version}/rollback`);
}

/** 内容模型列表 */
export function fetchModels() {
  return get<Array<Record<string, any>>>('/content-models');
}

/** 新建模型 */
export function createModel(data: Record<string, unknown>) {
  return post('/content-models', data);
}

/** 更新模型 */
export function updateModel(id: string, data: Record<string, unknown>) {
  return put(`/content-models/${id}`, data);
}

/** 删除模型 */
export function deleteModel(id: string) {
  return del(`/content-models/${id}`);
}

/** 新增模型字段 */
export function createModelField(modelId: string, data: Record<string, unknown>) {
  return post(`/content-models/${modelId}/fields`, data);
}

/** 更新模型字段 */
export function updateModelField(modelId: string, fieldId: string, data: Record<string, unknown>) {
  return put(`/content-models/${modelId}/fields/${fieldId}`, data);
}

/** 删除模型字段 */
export function deleteModelField(modelId: string, fieldId: string) {
  return del(`/content-models/${modelId}/fields/${fieldId}`);
}

/** 栏目树 */
export function fetchCategoryTree(siteId?: string) {
  return get<Array<Record<string, any>>>('/categories/tree', siteId ? { siteId } : undefined);
}

/** 新建栏目 */
export function createCategory(data: Record<string, unknown>) {
  return post('/categories', data);
}

/** 更新栏目 */
export function updateCategory(id: string, data: Record<string, unknown>) {
  return put(`/categories/${id}`, data);
}

/** 移动栏目 */
export function moveCategory(id: string, data: Record<string, unknown>) {
  return put(`/categories/${id}/move`, data);
}

/** 删除栏目 */
export function deleteCategory(id: string) {
  return del(`/categories/${id}`);
}
