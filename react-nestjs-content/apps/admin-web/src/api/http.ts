import axios from 'axios';
import type { AxiosRequestConfig } from 'axios';
import { useAuthStore } from '../stores/auth';

/** 后端错误包络 */
export interface ApiError {
  code: number;
  messageKey: string;
  data?: { args?: Record<string, unknown> } | null;
  traceId?: string;
}

/** 统一响应包络 */
interface Envelope<T> {
  code: number;
  messageKey: string;
  data: T;
  traceId: string;
}

/** 业务请求客户端：自动解包、无感刷新、错误归一 */
export const http = axios.create({ baseURL: '/api/v1', withCredentials: true, timeout: 30_000 });

http.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

let refreshing: Promise<string | null> | null = null;

/**
 * 使用 HttpOnly Refresh Cookie 换取新的 Access Token（单飞，避免并发风暴）。
 * @returns 新 token 或 null
 */
async function refreshToken(): Promise<string | null> {
  try {
    const response = await axios.post<Envelope<{ accessToken: string; user: unknown }>>(
      '/api/v1/auth/refresh',
      {},
      { withCredentials: true },
    );
    const payload = response.data.data;
    useAuthStore.getState().setToken(payload.accessToken);
    return payload.accessToken;
  } catch {
    return null;
  }
}

http.interceptors.response.use(
  (response) => {
    const body = response.data as Envelope<unknown> | undefined;
    if (body && typeof body === 'object' && 'code' in body) {
      if (body.code !== 0) return Promise.reject(body as ApiError);
      return body.data as never;
    }
    return response.data as never;
  },
  async (error) => {
    const status = error?.response?.status as number | undefined;
    const body = error?.response?.data as ApiError | undefined;
    const original = error?.config as (AxiosRequestConfig & { _retried?: boolean }) | undefined;
    const url = String(original?.url ?? '');

    if (status === 401 && original && !original._retried && !url.includes('/auth/login') && !url.includes('/auth/refresh')) {
      original._retried = true;
      refreshing = refreshing ?? refreshToken();
      const token = await refreshing;
      refreshing = null;
      if (token) {
        original.headers = { ...(original.headers ?? {}), Authorization: `Bearer ${token}` };
        return http.request(original);
      }
      useAuthStore.getState().clear();
      if (!window.location.pathname.startsWith('/login')) window.location.href = '/login';
    }

    if (body && typeof body.code === 'number') return Promise.reject(body);
    return Promise.reject({
      code: 90000,
      messageKey: 'error.common.network',
      data: { args: { message: error?.message } },
    } satisfies ApiError);
  },
);

/**
 * 发起请求并解包 data。
 * @param config 请求配置
 */
export function request<T>(config: AxiosRequestConfig): Promise<T> {
  // 响应拦截器已解包为业务数据，此处仅做类型收窄
  return http.request(config) as unknown as Promise<T>;
}

/** 上传文件（multipart） */
export function uploadFile<T>(url: string, file: File, extra?: Record<string, string>): Promise<T> {
  const form = new FormData();
  form.append('file', file);
  Object.entries(extra ?? {}).forEach(([key, value]) => form.append(key, value));
  return request<T>({ url, method: 'POST', data: form, headers: { 'Content-Type': 'multipart/form-data' } });
}
