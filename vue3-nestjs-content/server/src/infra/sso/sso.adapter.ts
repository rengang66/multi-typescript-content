/** SSO 适配器接口（OIDC/SAML 预留） */
export interface SsoAdapter {
  /** 获取 SSO 登录页地址 */
  getLoginUrl(): Promise<string>;
  /** 处理 SSO 回调 */
  handleCallback(code: string): Promise<{ username: string; nickname?: string }>;
}

/** SSO 适配器注入 token */
export const SSO_ADAPTER = Symbol('SSO_ADAPTER');
