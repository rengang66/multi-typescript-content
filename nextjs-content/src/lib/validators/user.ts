import { z } from 'zod'

/** 登录表单 */
export const loginSchema = z.object({
  username: z.string().min(1, '请输入用户名').max(50),
  password: z.string().min(1, '请输入密码').max(100)
})

/** 修改密码 */
export const changePasswordSchema = z
  .object({
    oldPassword: z.string().min(1, '请输入原密码'),
    newPassword: z.string().min(8, '新密码至少 8 位').max(100),
    confirmPassword: z.string().min(8, '请再次输入新密码').max(100)
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    message: '两次输入的新密码不一致',
    path: ['confirmPassword']
  })

/** 新建用户 */
export const userCreateSchema = z.object({
  username: z
    .string()
    .min(3, '用户名至少 3 位')
    .max(32)
    .regex(/^[a-zA-Z0-9_.-]+$/, '用户名仅支持字母、数字、下划线、点、短横线'),
  password: z.string().min(8, '密码至少 8 位').max(100),
  realName: z.string().max(50).optional(),
  email: z.string().email('邮箱格式不正确').optional().or(z.literal('')),
  phone: z.string().max(20).optional(),
  departmentId: z.string().optional(),
  roleIds: z.array(z.string().min(1)).default([])
})

/** 更新用户资料 */
export const userUpdateSchema = z.object({
  id: z.string().min(1),
  realName: z.string().max(50).optional(),
  email: z.string().email('邮箱格式不正确').optional().or(z.literal('')),
  phone: z.string().max(20).optional(),
  departmentId: z.string().optional(),
  status: z.enum(['ACTIVE', 'DISABLED']).optional()
})

/** 分配角色 */
export const assignRolesSchema = z.object({
  userId: z.string().min(1),
  roleIds: z.array(z.string().min(1)).max(20)
})

/** 保存角色权限矩阵 */
export const saveRolePermissionsSchema = z.object({
  roleId: z.string().min(1),
  permissionIds: z.array(z.string().min(1))
})

/** 设置用户数据权限 */
export const dataScopeSchema = z.object({
  userId: z.string().min(1),
  scopes: z.array(
    z.object({
      scopeType: z.enum(['SITE', 'CATEGORY']),
      scopeId: z.string().min(1)
    })
  )
})

export type LoginInput = z.infer<typeof loginSchema>
