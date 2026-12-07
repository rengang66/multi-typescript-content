import bcrypt from 'bcryptjs'
import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'
import { ConflictError, NotFoundError, StateError, ValidationError } from '@/lib/errors'
import { invalidatePermissionCache } from '@/lib/permission-cache'
import type { DbClient } from './types'
import { logOp } from './log.service'

const BCRYPT_COST = 10

/** 登录校验：状态、软删除、bcrypt 密码 */
export async function verifyCredentials(
  username: string,
  password: string
): Promise<{ id: string; username: string; mustChangePwd: boolean } | null> {
  const user = await prisma.user.findFirst({ where: { username, deletedAt: null } })
  if (!user || user.status !== 'ACTIVE') return null
  const matched = await bcrypt.compare(password, user.passwordHash)
  if (!matched) return null
  return { id: user.id, username: user.username, mustChangePwd: user.mustChangePwd }
}

/** 确认用户仍为启用状态（禁用后在线会话立即失效） */
export async function assertUserActive(userId: string): Promise<void> {
  const user = await prisma.user.findFirst({ where: { id: userId, deletedAt: null } })
  if (!user) throw new StateError('账号不存在或已停用')
  if (user.status !== 'ACTIVE') throw new StateError('账号已被禁用')
}

/** 修改密码（首登强制改密也走这里） */
export async function changePassword(userId: string, oldPassword: string, newPassword: string): Promise<void> {
  const user = await prisma.user.findFirst({ where: { id: userId, deletedAt: null } })
  if (!user) throw new NotFoundError('用户不存在')
  const matched = await bcrypt.compare(oldPassword, user.passwordHash)
  if (!matched) throw new ValidationError('原密码不正确')
  if (oldPassword === newPassword) throw new ValidationError('新密码不能与原密码相同')
  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_COST)
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { passwordHash, mustChangePwd: false } })
    await logOp(tx, { userId, action: 'user.changePassword', targetType: 'User', targetId: userId })
  })
}

export interface UserListQuery {
  page: number
  pageSize: number
  keyword?: string
}

/** 用户列表（含角色） */
export async function listUsers(query: UserListQuery) {
  const where: Prisma.UserWhereInput = { deletedAt: null }
  if (query.keyword) {
    where.OR = [
      { username: { contains: query.keyword } },
      { realName: { contains: query.keyword } },
      { email: { contains: query.keyword } }
    ]
  }
  const skip = (query.page - 1) * query.pageSize
  const [items, total] = await Promise.all([
    prisma.user.findMany({
      where,
      include: { roles: { include: { role: true } } },
      orderBy: { createdAt: 'desc' },
      skip,
      take: query.pageSize
    }),
    prisma.user.count({ where })
  ])
  return { items, total, page: query.page, pageSize: query.pageSize }
}

export interface CreateUserInput {
  username: string
  password: string
  realName?: string
  email?: string
  phone?: string
  departmentId?: string
  roleIds: string[]
}

/** 新建用户（bcrypt 哈希 + 首登强制改密） */
export async function createUser(input: CreateUserInput, operatorId: string) {
  const exists = await prisma.user.findFirst({ where: { username: input.username } })
  if (exists) throw new ConflictError('用户名已存在')
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_COST)
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        username: input.username,
        passwordHash,
        realName: input.realName || null,
        email: input.email || null,
        phone: input.phone || null,
        departmentId: input.departmentId || null,
        mustChangePwd: true
      }
    })
    if (input.roleIds.length > 0) {
      await tx.userRole.createMany({ data: input.roleIds.map((roleId) => ({ userId: user.id, roleId })) })
    }
    await logOp(tx, {
      userId: operatorId,
      action: 'user.create',
      targetType: 'User',
      targetId: user.id,
      after: { username: user.username, roles: input.roleIds }
    })
    return user
  })
}

/** 更新用户基础资料 */
export async function updateUser(input: {
  id: string
  realName?: string
  email?: string
  phone?: string
  departmentId?: string
  status?: 'ACTIVE' | 'DISABLED'
}, operatorId: string): Promise<void> {
  const user = await prisma.user.findFirst({ where: { id: input.id, deletedAt: null } })
  if (!user) throw new NotFoundError('用户不存在')
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: input.id },
      data: {
        realName: input.realName ?? user.realName,
        email: input.email ?? user.email,
        phone: input.phone ?? user.phone,
        departmentId: input.departmentId ?? user.departmentId,
        status: input.status ?? user.status
      }
    })
    await logOp(tx, {
      userId: operatorId,
      action: 'user.update',
      targetType: 'User',
      targetId: input.id,
      before: { status: user.status, realName: user.realName },
      after: { status: input.status ?? user.status, realName: input.realName ?? user.realName }
    })
  })
  invalidatePermissionCache(input.id)
}

/** 禁用用户 */
export async function disableUser(userId: string, operatorId: string): Promise<void> {
  await updateUser({ id: userId, status: 'DISABLED' }, operatorId)
}

/** 分配角色（立即失效权限缓存） */
export async function assignRoles(userId: string, roleIds: string[], operatorId: string): Promise<void> {
  const user = await prisma.user.findFirst({ where: { id: userId, deletedAt: null } })
  if (!user) throw new NotFoundError('用户不存在')
  await prisma.$transaction(async (tx) => {
    await tx.userRole.deleteMany({ where: { userId } })
    if (roleIds.length > 0) {
      await tx.userRole.createMany({ data: roleIds.map((roleId) => ({ userId, roleId })) })
    }
    await logOp(tx, { userId: operatorId, action: 'user.assignRoles', targetType: 'User', targetId: userId, after: { roleIds } })
  })
  invalidatePermissionCache(userId)
}

/** 角色列表（含权限） */
export async function listRolesWithPermissions() {
  return prisma.role.findMany({
    include: { permissions: { include: { permission: true } } },
    orderBy: { code: 'asc' }
  })
}

/** 权限字典 */
export async function listPermissions() {
  return prisma.permission.findMany({ orderBy: [{ type: 'asc' }, { code: 'asc' }] })
}

/** 保存角色权限矩阵（清空全部权限缓存） */
export async function saveRolePermissions(roleId: string, permissionIds: string[], operatorId: string): Promise<void> {
  const role = await prisma.role.findUnique({ where: { id: roleId } })
  if (!role) throw new NotFoundError('角色不存在')
  await prisma.$transaction(async (tx) => {
    await tx.rolePermission.deleteMany({ where: { roleId } })
    if (permissionIds.length > 0) {
      await tx.rolePermission.createMany({ data: permissionIds.map((permissionId) => ({ roleId, permissionId })) })
    }
    await logOp(tx, {
      userId: operatorId,
      action: 'role.savePermissions',
      targetType: 'Role',
      targetId: roleId,
      after: { permissionIds }
    })
  })
  invalidatePermissionCache()
}

/** 设置用户数据权限 */
export async function setDataScopes(
  userId: string,
  scopes: { scopeType: 'SITE' | 'CATEGORY'; scopeId: string }[],
  operatorId: string
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.dataScope.deleteMany({ where: { userId } })
    if (scopes.length > 0) {
      await tx.dataScope.createMany({
        data: scopes.map((s) => ({ userId, scopeType: s.scopeType, scopeId: s.scopeId }))
      })
    }
    await logOp(tx, { userId: operatorId, action: 'user.setDataScope', targetType: 'User', targetId: userId, after: { scopes } })
  })
}

/** 查询拥有指定角色编码的用户 ID（用于审核通知） */
export async function findUserIdsByRoleCodes(db: DbClient, roleCodes: string[]): Promise<string[]> {
  if (roleCodes.length === 0) return []
  const rows = await db.userRole.findMany({
    where: {
      role: { code: { in: roleCodes } },
      user: { status: 'ACTIVE', deletedAt: null }
    },
    select: { userId: true }
  })
  return [...new Set(rows.map((r) => r.userId))]
}

/** 查询用户拥有的角色编码 */
export async function getRoleCodesOfUser(userId: string): Promise<string[]> {
  const rows = await prisma.userRole.findMany({ where: { userId }, include: { role: true } })
  return rows.map((r) => r.role.code)
}

/** 部门列表 */
export async function listDepartments() {
  return prisma.department.findMany({ orderBy: { name: 'asc' } })
}
