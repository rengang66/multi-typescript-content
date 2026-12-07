'use server'

import { revalidatePath } from 'next/cache'
import { requireLogin, requirePermission } from '@/lib/rbac'
import { fail, ok } from '@/lib/errors'
import { unstable_update } from '@/lib/auth'
import {
  assignRolesSchema,
  changePasswordSchema,
  dataScopeSchema,
  saveRolePermissionsSchema,
  userCreateSchema,
  userUpdateSchema
} from '@/lib/validators/user'
import * as userService from '@/server/services/user.service'

/** 新建用户 */
export async function createUserAction(input: unknown) {
  try {
    const operator = await requirePermission('system:user:manage')
    const data = userCreateSchema.parse(input)
    const user = await userService.createUser(data, operator.id)
    revalidatePath('/system/users')
    return ok({ id: user.id })
  } catch (error) {
    return fail(error)
  }
}

/** 更新用户 */
export async function updateUserAction(input: unknown) {
  try {
    const operator = await requirePermission('system:user:manage')
    const data = userUpdateSchema.parse(input)
    await userService.updateUser(data, operator.id)
    revalidatePath('/system/users')
    return ok({ id: data.id })
  } catch (error) {
    return fail(error)
  }
}

/** 禁用用户 */
export async function disableUserAction(input: unknown) {
  try {
    const operator = await requirePermission('system:user:manage')
    const { id } = userUpdateSchema.pick({ id: true }).parse(input)
    await userService.disableUser(id, operator.id)
    revalidatePath('/system/users')
    return ok({ id })
  } catch (error) {
    return fail(error)
  }
}

/** 分配角色 */
export async function assignRolesAction(input: unknown) {
  try {
    const operator = await requirePermission('system:user:manage')
    const data = assignRolesSchema.parse(input)
    await userService.assignRoles(data.userId, data.roleIds, operator.id)
    revalidatePath('/system/users')
    return ok({ userId: data.userId })
  } catch (error) {
    return fail(error)
  }
}

/** 保存角色权限矩阵 */
export async function saveRolePermissionsAction(input: unknown) {
  try {
    const operator = await requirePermission('system:role:manage')
    const data = saveRolePermissionsSchema.parse(input)
    await userService.saveRolePermissions(data.roleId, data.permissionIds, operator.id)
    revalidatePath('/system/roles')
    return ok({ roleId: data.roleId })
  } catch (error) {
    return fail(error)
  }
}

/** 设置用户数据权限 */
export async function setDataScopesAction(input: unknown) {
  try {
    const operator = await requirePermission('system:user:manage')
    const data = dataScopeSchema.parse(input)
    await userService.setDataScopes(data.userId, data.scopes, operator.id)
    revalidatePath('/system/users')
    return ok({ userId: data.userId })
  } catch (error) {
    return fail(error)
  }
}

/** 修改自己的密码（首登强制改密） */
export async function changePasswordAction(input: unknown) {
  try {
    const user = await requireLogin()
    const data = changePasswordSchema.parse(input)
    await userService.changePassword(user.id, data.oldPassword, data.newPassword)
    // 立即刷新会话中的首登标记，避免中间件继续强制跳转
    await unstable_update({ user: { mustChangePwd: false } })
    return ok({ changed: true })
  } catch (error) {
    return fail(error)
  }
}
