/** 令牌与用户信息本地存储封装 */
const ACCESS_KEY = 'cms_access_token';
const REFRESH_KEY = 'cms_refresh_token';

/**
 * 读取 access token。
 */
export function getAccessToken(): string {
  return localStorage.getItem(ACCESS_KEY) ?? '';
}

/**
 * 读取 refresh token。
 */
export function getRefreshToken(): string {
  return localStorage.getItem(REFRESH_KEY) ?? '';
}

/**
 * 写入双令牌。
 * @param accessToken 访问令牌
 * @param refreshToken 刷新令牌
 */
export function setTokens(accessToken: string, refreshToken: string): void {
  localStorage.setItem(ACCESS_KEY, accessToken);
  localStorage.setItem(REFRESH_KEY, refreshToken);
}

/** 清空令牌 */
export function clearTokens(): void {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
}
