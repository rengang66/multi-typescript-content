import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { AuthUser } from '../types';

/** 免登录元数据 key */
export const IS_PUBLIC_KEY = 'isPublic';
/** 权限码元数据 key */
export const PERM_KEY = 'perm';
/** 操作日志元数据 key */
export const LOG_KEY = 'log';

/**
 * 标记接口无需登录。
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/**
 * 声明接口所需权限码（任一满足即可）。
 * @param codes 权限码列表，如 content:create
 */
export const Perm = (...codes: string[]) => SetMetadata(PERM_KEY, codes);

/**
 * 声明接口操作日志元数据。
 * @param action 动作标识，如 content.create
 * @param target 操作对象
 */
export const Log = (action: string, target?: string) => SetMetadata(LOG_KEY, { action, target });

/**
 * 注入当前登录用户。
 */
export const CurrentUser = createParamDecorator((data: keyof AuthUser | undefined, ctx: ExecutionContext) => {
  const request = ctx.switchToHttp().getRequest();
  const user = request.user as AuthUser | undefined;
  if (!data) return user;
  return user?.[data];
});
