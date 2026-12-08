import type { ExecutionContext } from '@nestjs/common';
import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { OidcStrategy } from './oidc.strategy';

/**
 * 本地登录守卫：把策略内的业务异常（锁定/禁用）原样抛出，而不是统一 401。
 */
@Injectable()
export class LocalAuthGuard extends AuthGuard('local') {
  /**
   * @param error 策略错误
   * @param user 校验通过的用户
   */
  override handleRequest<TUser = unknown>(error: unknown, user: TUser): TUser {
    if (error) throw error as Error;
    return user;
  }
}

/**
 * OIDC 守卫：未配置时直接返回 10005，配置后交给 passport 重定向。
 */
@Injectable()
export class OidcAuthGuard extends AuthGuard('oidc') {
  constructor(private readonly oidc: OidcStrategy) {
    super();
  }

  /**
   * @param context 执行上下文
   */
  override canActivate(context: ExecutionContext) {
    this.oidc.assertConfigured();
    return super.canActivate(context);
  }
}
