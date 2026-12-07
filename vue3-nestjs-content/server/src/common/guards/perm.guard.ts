import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PERM_KEY } from '../decorators';
import { AuthUser } from '../types';

/**
 * 权限守卫：校验 @Perm 声明的权限码，超级管理员直通。
 */
@Injectable()
export class PermGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  /** 校验当前用户是否具备所需权限码（任一满足） */
  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<string[]>(PERM_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required || required.length === 0) return true;

    const request = context.switchToHttp().getRequest();
    const user = request.user as AuthUser | undefined;
    if (!user) throw new UnauthorizedException('登录已失效，请重新登录');
    if (user.roleCodes.includes('SUPER_ADMIN')) return true;

    const allowed = required.some((code) => user.permissions.includes(code));
    if (!allowed) throw new ForbiddenException('无权访问该资源');
    return true;
  }
}
