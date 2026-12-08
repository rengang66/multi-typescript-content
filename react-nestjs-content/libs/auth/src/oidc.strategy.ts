import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy } from 'passport-openidconnect';
import { BusinessException } from '../../common/src';
import { CONFIG_KEYS, SystemConfigService } from '../../config/src';
import { AUTH_ERRORS } from './auth.constants';

/** OIDC 回调用户信息 */
export interface OidcProfile {
  sub: string;
  name?: string;
  email?: string;
}

/**
 * OIDC SSO 策略：端点与凭据全部来自 config 模块（未配置时拒绝登录）。
 */
@Injectable()
export class OidcStrategy extends PassportStrategy(Strategy, 'oidc') {
  constructor(private readonly config: SystemConfigService) {
    // 未配置时用占位地址构造，真正的调用由 assertConfigured 提前拦截
    super({
      issuer: config.get(CONFIG_KEYS.oidcIssuer, 'https://unconfigured.local'),
      authorizationURL: config.get(CONFIG_KEYS.oidcAuthorizationEndpoint, 'https://unconfigured.local/authorize'),
      tokenURL: config.get(CONFIG_KEYS.oidcTokenEndpoint, 'https://unconfigured.local/token'),
      userInfoURL: config.get(CONFIG_KEYS.oidcUserinfoEndpoint, 'https://unconfigured.local/userinfo'),
      clientID: config.get(CONFIG_KEYS.oidcClientId, 'unconfigured'),
      clientSecret: config.getSecret(CONFIG_KEYS.oidcClientSecret) || 'unconfigured',
      callbackURL: config.get(CONFIG_KEYS.oidcRedirectUri, 'http://localhost:3000/api/v1/auth/sso/callback'),
      scope: config.get(CONFIG_KEYS.oidcScopes, 'openid profile email').split(/\s+/),
    });
  }

  /**
   * 断言 OIDC 已配置，否则返回 10005。
   */
  assertConfigured(): void {
    const required = [
      CONFIG_KEYS.oidcIssuer,
      CONFIG_KEYS.oidcAuthorizationEndpoint,
      CONFIG_KEYS.oidcTokenEndpoint,
      CONFIG_KEYS.oidcClientId,
      CONFIG_KEYS.oidcClientSecret,
    ];
    const missing = required.filter((key) => !this.config.getSecret(key) && !this.config.get(key));
    if (missing.length > 0) {
      throw new BusinessException(AUTH_ERRORS.SSO_NOT_CONFIGURED, 'error.auth.ssoNotConfigured', 400, {
        keys: missing,
      });
    }
  }

  /**
   * @param _issuer 签发方
   * @param profile OIDC profile
   * @param done 回调
   */
  validate(_issuer: string, profile: any, done: (error: Error | null, user?: OidcProfile) => void): void {
    if (!profile?.id) {
      done(new BusinessException(AUTH_ERRORS.TOKEN_INVALID, 'error.auth.ssoInvalid', 401));
      return;
    }
    done(null, {
      sub: profile.id,
      name: profile.displayName,
      email: profile.emails?.[0]?.value,
    });
  }
}
