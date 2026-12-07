import { redirect } from 'next/navigation'
import { auth } from './auth'
import { prisma } from './db'
import { ForbiddenError, UnauthorizedError } from './errors'
import { getCachedPermissions, setCachedPermissions } from './permission-cache'
import { buildDataScopeFromScopes, type DataScope } from './data-scope'

export { buildDataScopeFromScopes, dataScopeToContentWhere } from './data-scope'
export type { DataScope } from './data-scope'

export interface SessionUser {
  id: string
  name?: string | null
  mustChangePwd?: boolean
}

/** 获取当前登录用户（未登录返回 null） */
export async function getSessionUser(): Promise<SessionUser | null> {
  const session = await auth()
  const id = session?.user?.id
  if (!id) return null
  return { id, name: session.user.name, mustChangePwd: session.user.mustChangePwd }
}

/**
 * 读取用户权限集合（缓存 5 分钟）
 * ADMIN 角色展开为通配符 '*'
 */
export async function getPermissionSet(userId: string): Promise<Set<string>> {
  const cached = getCachedPermissions(userId)
  if (cached) return cached

  const userRoles = await prisma.userRole.findMany({
    where: { userId },
    include: {
      role: {
        include: {
          permissions: { include: { permission: true } }
        }
      }
    }
  })

  const perms = new Set<string>()
  for (const ur of userRoles) {
    if (ur.role.code === 'ADMIN') perms.add('*')
    for (const rp of ur.role.permissions) perms.add(rp.permission.code)
  }
  setCachedPermissions(userId, perms)
  return perms
}

/** 判断用户是否具备某个权限码 */
export async function hasPermission(userId: string, code: string): Promise<boolean> {
  const perms = await getPermissionSet(userId)
  return perms.has('*') || perms.has(code)
}

/** 仅要求登录（个人密码修改等场景） */
export async function requireLogin(): Promise<SessionUser> {
  const user = await getSessionUser()
  if (!user) throw new UnauthorizedError()
  return user
}

/**
 * Server Action 权限守卫：未登录抛 Unauthorized，无权限抛 Forbidden
 * 每个写操作 Action 首行必须调用
 */
export async function requirePermission(code: string): Promise<SessionUser> {
  const user = await getSessionUser()
  if (!user) throw new UnauthorizedError()
  if (!(await hasPermission(user.id, code))) throw new ForbiddenError(code)
  return user
}

/**
 * 页面权限守卫：无权限跳转 /403
 */
export async function requirePagePermission(code: string): Promise<SessionUser> {
  const user = await getSessionUser()
  if (!user) redirect('/login')
  if (!(await hasPermission(user.id, code))) redirect('/403')
  return user
}

/**
 * 构建用户数据权限：管理员返回全量，否则按 DataScope 限定
 */
export async function buildDataScope(userId: string): Promise<DataScope> {
  const perms = await getPermissionSet(userId)
  if (perms.has('*')) return { isAdmin: true, siteIds: [], categoryIds: null }
  const scopes = await prisma.dataScope.findMany({ where: { userId } })
  return buildDataScopeFromScopes(scopes, false)
}
