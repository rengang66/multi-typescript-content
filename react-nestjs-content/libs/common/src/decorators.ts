import type { ExecutionContext } from '@nestjs/common';
import { createParamDecorator, SetMetadata } from '@nestjs/common';
import type { AuthUser } from './types';

/** 标记接口为公开（跳过 JWT 校验） */
export const IS_PUBLIC_KEY = 'cms:isPublic';
export const Public = (): MethodDecorator & ClassDecorator => SetMetadata(IS_PUBLIC_KEY, true);

/** 声明接口所需权限码 */
export const PERMISSIONS_KEY = 'cms:permissions';
/**
 * 声明访问某接口需要的权限码（全部命中才放行）。
 * @param codes 权限码，例如 content:content:create
 */
export const RequirePermissions = (...codes: string[]): MethodDecorator & ClassDecorator =>
  SetMetadata(PERMISSIONS_KEY, codes);

/** 操作日志标记：声明动作名与目标类型 */
export const OPERATION_KEY = 'cms:operation';
/**
 * 声明写操作的日志元数据。
 * @param action 动作名，例如 content:create
 * @param targetType 目标类型，例如 Content
 */
export const OperationLog = (action: string, targetType: string): MethodDecorator =>
  SetMetadata(OPERATION_KEY, { action, targetType });

/**
 * 取当前登录用户。
 * @param key 可选，取用户对象上的某字段
 * @param ctx 执行上下文
 */
export const CurrentUser = createParamDecorator(
  (key: keyof AuthUser | undefined, ctx: ExecutionContext): unknown => {
    const request = ctx.switchToHttp().getRequest<{ user?: AuthUser }>();
    const user = request.user;
    if (!user) return undefined;
    return key ? user[key] : user;
  },
);
