import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { SsoAdapter } from './sso.adapter';

/**
 * Mock SSO 适配器：本期未启用，调用即返回 503，保留 OIDC/SAML 实现位。
 */
@Injectable()
export class MockSsoAdapter implements SsoAdapter {
  /** 未启用时直接抛错 */
  async getLoginUrl(): Promise<string> {
    throw new ServiceUnavailableException('SSO 登录未启用');
  }

  /** 未启用时直接抛错 */
  async handleCallback(): Promise<{ username: string; nickname?: string }> {
    throw new ServiceUnavailableException('SSO 登录未启用');
  }
}
