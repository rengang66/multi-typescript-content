import { z } from 'zod';
import { pageQuerySchema } from '../../common/src';

/** 登录入参 */
export const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
  captcha: z.string().optional(),
});

/** 修改密码入参 */
export const changePasswordSchema = z.object({
  oldPassword: z.string().min(1),
  newPassword: z.string().min(8),
});

/** 用户查询 */
export const userListQuerySchema = pageQuerySchema.extend({
  keyword: z.string().optional(),
  status: z.string().optional(),
});

/** 创建用户 */
export const createUserSchema = z.object({
  username: z.string().min(3).max(40),
  password: z.string().min(8).optional(),
  realName: z.string().min(1),
  email: z.string().email().optional(),
  phone: z.string().optional(),
  status: z.enum(['ACTIVE', 'DISABLED']).optional(),
  roleIds: z.array(z.string()).default([]),
});

/** 更新用户 */
export const updateUserSchema = z.object({
  realName: z.string().optional(),
  email: z.string().email().optional(),
  phone: z.string().optional(),
  status: z.enum(['ACTIVE', 'DISABLED']).optional(),
  roleIds: z.array(z.string()).optional(),
  locale: z.string().optional(),
});

/** 角色入参 */
export const roleSchema = z.object({
  code: z.string().min(2).max(40).optional(),
  name: z.string().min(1),
  dataScope: z.enum(['ALL', 'SITE', 'CATEGORY', 'SELF']).default('ALL'),
  scopeValue: z.array(z.string()).optional(),
  permissionIds: z.array(z.string()).optional(),
});

/** 操作日志查询 */
export const operationLogQuerySchema = pageQuerySchema.extend({
  action: z.string().optional(),
  userId: z.string().optional(),
});
