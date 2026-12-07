import axios, { AxiosError, AxiosRequestConfig, AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import { message } from 'ant-design-vue';
import { clearTokens, getAccessToken, getRefreshToken, setTokens } from './auth';

/** 后端统一响应体 */
export interface ApiResponse<T = unknown> {
  code: number;
  message: string;
  data: T;
}

/** 扩展请求配置 */
interface RetryConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
  skipErrorTip?: boolean;
}

const baseURL = import.meta.env.VITE_API_BASE ?? '/api';

/** 主请求实例：token 注入、401 刷新重放、统一错误提示 */
const request = axios.create({ baseURL, timeout: 30000 });

let refreshing = false;
let waiters: Array<(token: string | null) => void> = [];

/**
 * 使用 refreshToken 换取新令牌（独立实例，避免拦截器递归）。
 */
async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return null;
  try {
    const response = await axios.post<ApiResponse<{ accessToken: string; refreshToken: string }>>(
      `${baseURL}/auth/refresh`,
      { refreshToken },
    );
    const data = response.data?.data;
    if (!data?.accessToken) return null;
    setTokens(data.accessToken, data.refreshToken);
    return data.accessToken;
  } catch {
    return null;
  }
}

/** 跳转登录页并清理登录态 */
function redirectLogin(): void {
  clearTokens();
  if (!location.pathname.startsWith('/login')) {
    location.href = `/login?redirect=${encodeURIComponent(location.pathname + location.search)}`;
  }
}

request.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

request.interceptors.response.use((response: AxiosResponse): any => {
  // 文件下载直接返回原始响应
  if (response.config.responseType === 'blob') return response;
  const payload = response.data as ApiResponse;
  if (payload && typeof payload === 'object' && 'code' in payload && payload.code !== 0) {
    if (!(response.config as RetryConfig).skipErrorTip) message.error(payload.message || '请求失败');
    return Promise.reject(new Error(payload.message || '请求失败'));
  }
  return payload?.data ?? payload;
},
  async (error: AxiosError<ApiResponse>) => {
    const config = error.config as RetryConfig | undefined;
    const status = error.response?.status;
    const url = config?.url ?? '';

    if (status === 401 && config && !config._retry && !url.includes('/auth/login') && !url.includes('/auth/refresh')) {
      config._retry = true;
      if (refreshing) {
        const token = await new Promise<string | null>((resolve) => waiters.push(resolve));
        if (!token) {
          redirectLogin();
          return Promise.reject(error);
        }
        config.headers.Authorization = `Bearer ${token}`;
        return request(config);
      }
      refreshing = true;
      const token = await refreshAccessToken();
      refreshing = false;
      waiters.forEach((resolve) => resolve(token));
      waiters = [];
      if (!token) {
        redirectLogin();
        return Promise.reject(error);
      }
      config.headers.Authorization = `Bearer ${token}`;
      return request(config);
    }

    const apiMessage = error.response?.data?.message;
    const tip = apiMessage || error.message || '网络异常，请稍后重试';
    if (!config?.skipErrorTip) message.error(tip);
    if (status === 403 && apiMessage) message.warning(apiMessage);
    return Promise.reject(new Error(tip));
  },
);

/** 通用 GET 请求 */
export function get<T = any>(url: string, params?: Record<string, unknown>, config?: AxiosRequestConfig): Promise<T> {
  return request.get(url, { params, ...config }) as unknown as Promise<T>;
}

/** 通用 POST 请求 */
export function post<T = any>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> {
  return request.post(url, data, config) as unknown as Promise<T>;
}

/** 通用 PUT 请求 */
export function put<T = any>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> {
  return request.put(url, data, config) as unknown as Promise<T>;
}

/** 通用 DELETE 请求 */
export function del<T = any>(url: string, config?: AxiosRequestConfig): Promise<T> {
  return request.delete(url, config) as unknown as Promise<T>;
}

/**
 * 文件上传（multipart）。
 * @param url 接口地址
 * @param file 文件
 * @param extra 额外表单字段
 */
export function upload<T = any>(url: string, file: File, extra?: Record<string, string>): Promise<T> {
  const formData = new FormData();
  formData.append('file', file);
  Object.entries(extra ?? {}).forEach(([key, value]) => formData.append(key, value));
  return request.post(url, formData, { headers: { 'Content-Type': 'multipart/form-data' } }) as unknown as Promise<T>;
}

/**
 * 文件下载并触发浏览器保存。
 * @param url 接口地址
 * @param params 查询参数
 * @param filename 保存文件名
 */
export async function download(url: string, params?: Record<string, unknown>, filename?: string): Promise<void> {
  const response = (await request.get(url, { params, responseType: 'blob' })) as unknown as AxiosResponse<Blob>;
  const blob = response.data instanceof Blob ? response.data : new Blob([response.data as unknown as BlobPart]);
  const disposition = String(response.headers?.['content-disposition'] ?? '');
  const matched = /filename="?([^";]+)"?/.exec(disposition);
  const name = filename ?? matched?.[1] ?? `download-${Date.now()}`;
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  URL.revokeObjectURL(link.href);
}

export default request;
