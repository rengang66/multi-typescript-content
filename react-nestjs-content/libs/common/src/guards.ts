import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { IS_PUBLIC_KEY, PERMISSIONS_KEY } from './decorators';
import { bizError } from './errors';
import type { AuthUser } from './types';

/**
 * JWT 守卫：@Public 标记的接口直接放行，其余要求合法 Access Token。
 */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  /**
   * @param context 执行上下文
   * @returns 是否放行
   */
  override canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;
    return super.canActivate(context);
  }
}

/**
 * 权限守卫：校验 @RequirePermissions 声明的权限码（支持 * 通配）。
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  /**
   * @param context 执行上下文
   * @returns 是否放行
   */
  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required || required.length === 0) return true;

    const request = context.switchToHttp().getRequest<{ user?: AuthUser }>();
    const permissions = new Set(request.user?.permissions ?? []);
    if (permissions.has('*')) return true;

    const missing = required.filter((code) => !permissions.has(code));
    if (missing.length > 0) {
      throw bizError.forbidden('error.auth.permissionDenied');
    }
    return true;
  }
}
