import { request, uploadFile } from './http';

/** 认证用户 */
export interface AuthUser {
  id: string;
  username: string;
  realName?: string | null;
  locale: string;
  roles: string[];
  permissions: string[];
  dataScope: 'ALL' | 'SITE' | 'CATEGORY' | 'SELF';
  scopeValue: string[];
}

/** 分页结果 */
export interface PageResult<T> {
  list: T[];
  total: number;
  page: number;
  pageSize: number;
}

/** 内容实体（接口返回） */
export interface ContentItem {
  id: string;
  siteId: string;
  categoryId: string;
  modelId: string;
  type: string;
  status: string;
  title: string;
  subtitle?: string | null;
  summary?: string | null;
  coverUrl?: string | null;
  author?: string | null;
  source?: string | null;
  body?: string | null;
  bodyFormat: string;
  seoTitle?: string | null;
  seoKeywords?: string | null;
  seoDescription?: string | null;
  urlAlias?: string | null;
  isOriginal: boolean;
  weight: number;
  isTop: boolean;
  isRecommend: boolean;
  extFields?: Record<string, unknown> | null;
  publishAt?: string | null;
  currentVersion: number;
  creatorId: string;
  tagIds?: string[];
  updatedAt?: string;
  createdAt?: string;
}

interface SessionPayload {
  accessToken: string;
  expiresIn: number;
  user: AuthUser;
  mustChangePassword: boolean;
}

/** 认证相关接口 */
export const authApi = {
  login: (body: { username: string; password: string }) =>
    request<SessionPayload>({ url: '/auth/login', method: 'POST', data: body }),
  refresh: () => request<SessionPayload>({ url: '/auth/refresh', method: 'POST' }),
  logout: () => request<{ success: boolean }>({ url: '/auth/logout', method: 'POST' }),
  me: () => request<{ user: AuthUser; mustChangePassword: boolean }>({ url: '/auth/me' }),
  changePassword: (body: { oldPassword: string; newPassword: string }) =>
    request<{ success: boolean }>({ url: '/auth/password', method: 'PUT', data: body }),
};

/** 内容相关接口 */
export const contentApi = {
  list: (params: Record<string, unknown>) => request<PageResult<ContentItem>>({ url: '/contents', params }),
  search: (params: Record<string, unknown>) =>
    request<PageResult<ContentItem & { titleHighlight: string; bodyHighlight: string }>>({
      url: '/contents/search',
      params,
    }),
  detail: (id: string) => request<ContentItem>({ url: `/contents/${id}` }),
  create: (body: Record<string, unknown>) => request<{ id: string }>({ url: '/contents', method: 'POST', data: body }),
  update: (id: string, body: Record<string, unknown>) =>
    request<{ success: boolean }>({ url: `/contents/${id}`, method: 'PUT', data: body }),
  saveDraft: (id: string, body: Record<string, unknown>) =>
    request<{ success: boolean; version: number }>({ url: `/contents/${id}/draft`, method: 'PUT', data: body }),
  remove: (id: string) => request<{ success: boolean }>({ url: `/contents/${id}`, method: 'DELETE' }),
  submit: (id: string) => request<Record<string, unknown>>({ url: `/contents/${id}/submit`, method: 'POST' }),
  publish: (id: string) => request<{ queued: boolean }>({ url: `/contents/${id}/publish`, method: 'POST' }),
  checkSensitive: (text: string) =>
    request<{ blocked: boolean; hits: Array<{ word: string; positions: number[] }> }>({
      url: '/contents/check-sensitive',
      method: 'POST',
      data: { text },
    }),
  models: () =>
    request<Array<{ id: string; name: string; code: string; fields: Array<Record<string, unknown>> }>>({
      url: '/content-models',
    }),
  classifications: () => request<Array<Record<string, unknown>>>({ url: '/classifications' }),
  tags: (keyword?: string) => request<Array<{ id: string; name: string; useCount: number }>>({
    url: '/tags',
    params: keyword ? { keyword } : undefined,
  }),
  createTag: (name: string) => request<{ id: string }>({ url: '/tags', method: 'POST', data: { name } }),
  versions: (id: string) =>
    request<Array<{ id: string; version: number; operatorId: string; createdAt: string }>>({
      url: `/contents/${id}/versions`,
    }),
  saveVersion: (id: string) => request<{ version: number }>({ url: `/contents/${id}/versions`, method: 'POST' }),
  diff: (id: string, from: number, to: number) =>
    request<Array<{ field: string; from: unknown; to: unknown; kind: string }>>({
      url: `/contents/${id}/versions/diff`,
      params: { from, to },
    }),
  rollback: (id: string, version: number) =>
    request<{ version: number }>({ url: `/contents/${id}/versions/${version}/rollback`, method: 'POST' }),
  sensitiveWords: () => request<Array<Record<string, unknown>>>({ url: '/sensitive-words' }),
  createSensitiveWord: (body: Record<string, unknown>) =>
    request<{ id: string }>({ url: '/sensitive-words', method: 'POST', data: body }),
  removeSensitiveWord: (id: string) =>
    request<{ success: boolean }>({ url: `/sensitive-words/${id}`, method: 'DELETE' }),
};

/** 审核相关接口 */
export const auditApi = {
  flows: () => request<Array<Record<string, unknown>>>({ url: '/audit-flows' }),
  createFlow: (body: Record<string, unknown>) =>
    request<{ id: string }>({ url: '/audit-flows', method: 'POST', data: body }),
  tasks: (status = 'PENDING') => request<Array<Record<string, unknown>>>({ url: '/audit/tasks', params: { status } }),
  approve: (id: string, comment?: string) =>
    request<Record<string, unknown>>({ url: `/audit/tasks/${id}/approve`, method: 'POST', data: { comment } }),
  reject: (id: string, comment: string) =>
    request<Record<string, unknown>>({ url: `/audit/tasks/${id}/reject`, method: 'POST', data: { comment } }),
  records: (contentId?: string) =>
    request<Array<Record<string, unknown>>>({ url: '/audit/records', params: contentId ? { contentId } : undefined }),
};

/** 发布相关接口 */
export const publishApi = {
  sites: () => request<Array<{ id: string; name: string; code: string; status: number }>>({ url: '/sites' }),
  createSite: (body: Record<string, unknown>) => request<{ id: string }>({ url: '/sites', method: 'POST', data: body }),
  updateSite: (id: string, body: Record<string, unknown>) =>
    request<{ success: boolean }>({ url: `/sites/${id}`, method: 'PUT', data: body }),
  removeSite: (id: string) => request<{ success: boolean }>({ url: `/sites/${id}`, method: 'DELETE' }),
  categories: (siteId?: string) =>
    request<Array<Record<string, unknown>>>({ url: '/categories', params: { siteId } }),
  createCategory: (body: Record<string, unknown>) =>
    request<{ id: string }>({ url: '/categories', method: 'POST', data: body }),
  updateCategory: (id: string, body: Record<string, unknown>) =>
    request<{ success: boolean }>({ url: `/categories/${id}`, method: 'PUT', data: body }),
  removeCategory: (id: string) => request<{ success: boolean }>({ url: `/categories/${id}`, method: 'DELETE' }),
  moveCategory: (id: string, body: Record<string, unknown>) =>
    request<{ success: boolean }>({ url: `/categories/${id}/move`, method: 'POST', data: body }),
  publish: (body: Record<string, unknown>) => request<Record<string, unknown>>({ url: '/publish', method: 'POST', data: body }),
  offline: (contentId: string) =>
    request<Record<string, unknown>>({ url: `/publish/${contentId}/offline`, method: 'POST', data: {} }),
  retry: (id: string) => request<Record<string, unknown>>({ url: `/publish/${id}/retry`, method: 'POST' }),
  records: (params: Record<string, unknown>) =>
    request<PageResult<Record<string, unknown>>>({ url: '/publish/records', params }),
  recommendSlots: (siteId?: string) =>
    request<Array<Record<string, unknown>>>({ url: '/recommend-slots', params: { siteId } }),
  createSlot: (body: Record<string, unknown>) =>
    request<{ id: string }>({ url: '/recommend-slots', method: 'POST', data: body }),
  removeSlot: (id: string) => request<{ success: boolean }>({ url: `/recommend-slots/${id}`, method: 'DELETE' }),
  replaceItems: (id: string, items: Array<{ contentId: string; sort?: number }>) =>
    request<{ success: boolean }>({ url: `/recommend-slots/${id}/items`, method: 'PUT', data: { items } }),
};

/** 媒体相关接口 */
export const mediaApi = {
  list: (params: Record<string, unknown>) =>
    request<PageResult<Record<string, unknown>>>({ url: '/media', params }),
  upload: (file: File, folderId?: string) =>
    uploadFile<Record<string, unknown>>('/media/upload', file, folderId ? { folderId } : undefined),
  remove: (id: string) => request<{ success: boolean }>({ url: `/media/${id}`, method: 'DELETE' }),
  folders: () => request<Array<Record<string, unknown>>>({ url: '/media/folders' }),
  createFolder: (body: Record<string, unknown>) =>
    request<{ id: string }>({ url: '/media/folders', method: 'POST', data: body }),
};

/** 互动相关接口 */
export const interactionApi = {
  comments: (params: Record<string, unknown>) =>
    request<PageResult<Record<string, unknown>>>({ url: '/comments', params }),
  approveComment: (id: string) => request<Record<string, unknown>>({ url: `/comments/${id}/approve`, method: 'POST' }),
  blockComment: (id: string) => request<Record<string, unknown>>({ url: `/comments/${id}/block`, method: 'POST' }),
  replyComment: (id: string, content: string) =>
    request<Record<string, unknown>>({ url: `/comments/${id}/reply`, method: 'POST', data: { content } }),
  notifications: (params: Record<string, unknown>) =>
    request<PageResult<Record<string, unknown>>>({ url: '/notifications', params }),
  markRead: (ids?: string[]) =>
    request<{ updated: number }>({ url: '/notifications/read', method: 'POST', data: { ids } }),
};

/** 分析相关接口 */
export const analyticsApi = {
  dashboard: (range: string) =>
    request<Record<string, unknown>>({ url: '/analytics/dashboard', params: { range } }),
  production: (params: Record<string, unknown>) =>
    request<Array<Record<string, unknown>>>({ url: '/analytics/production', params }),
  createReport: (body: Record<string, unknown>) =>
    request<{ name: string; rows: number; url: string }>({ url: '/analytics/reports', method: 'POST', data: body }),
};

/** 配置与用户相关接口 */
export const systemApi = {
  configs: (group?: string) =>
    request<Array<{ key: string; value: string; group: string; encrypted: boolean; masked: boolean }>>({
      url: '/configs',
      params: group ? { group } : undefined,
    }),
  saveConfigs: (items: Array<{ key: string; value: string; group: string; encrypted?: boolean }>) =>
    request<{ success: boolean }>({ url: '/configs', method: 'PUT', data: { items } }),
  jobs: (status?: string) => request<Array<Record<string, unknown>>>({ url: '/scheduled-jobs', params: { status } }),
  users: (params: Record<string, unknown>) =>
    request<PageResult<Record<string, unknown>>>({ url: '/users', params }),
  createUser: (body: Record<string, unknown>) => request<{ id: string }>({ url: '/users', method: 'POST', data: body }),
  updateUser: (id: string, body: Record<string, unknown>) =>
    request<{ success: boolean }>({ url: `/users/${id}`, method: 'PUT', data: body }),
  removeUser: (id: string) => request<{ success: boolean }>({ url: `/users/${id}`, method: 'DELETE' }),
  roles: () =>
    request<Array<{ id: string; code: string; name: string; dataScope: string; permissionIds: string[] }>>({
      url: '/roles',
    }),
  createRole: (body: Record<string, unknown>) => request<{ id: string }>({ url: '/roles', method: 'POST', data: body }),
  updateRole: (id: string, body: Record<string, unknown>) =>
    request<{ success: boolean }>({ url: `/roles/${id}`, method: 'PUT', data: body }),
  removeRole: (id: string) => request<{ success: boolean }>({ url: `/roles/${id}`, method: 'DELETE' }),
  permissions: () =>
    request<Array<{ id: string; code: string; name: string; children?: unknown[] }>>({ url: '/permissions' }),
  logs: (params: Record<string, unknown>) =>
    request<PageResult<Record<string, unknown>>>({ url: '/operation-logs', params }),
};
