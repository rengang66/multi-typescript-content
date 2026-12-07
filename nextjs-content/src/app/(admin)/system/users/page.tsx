import Link from 'next/link'
import { requirePagePermission } from '@/lib/rbac'
import { listDepartments, listRolesWithPermissions, listUsers } from '@/server/services/user.service'
import { formatDateTime, parsePagination } from '@/lib/utils'
import {
  UserManager,
  type DepartmentOption,
  type RoleOption,
  type UserRow
} from '@/components/system/user-manager'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export const dynamic = 'force-dynamic'

interface UsersPageProps {
  searchParams: Record<string, string | string[] | undefined>
}

/** 读取单个查询参数（数组取第一个） */
function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

/** 用户管理页面：用户列表 + 角色分配（分页与关键词来自 searchParams） */
export default async function UsersPage({ searchParams }: UsersPageProps) {
  await requirePagePermission('system:user:manage')

  const { page, pageSize } = parsePagination({
    page: firstParam(searchParams.page),
    pageSize: firstParam(searchParams.pageSize)
  })
  const keyword = firstParam(searchParams.keyword)?.trim() || undefined

  const [userResult, roles, departments] = await Promise.all([
    listUsers({ page, pageSize, keyword }),
    listRolesWithPermissions(),
    listDepartments()
  ])

  const users: UserRow[] = userResult.items.map((item) => ({
    id: item.id,
    username: item.username,
    realName: item.realName,
    email: item.email,
    status: item.status,
    createdAt: formatDateTime(item.createdAt),
    roles: item.roles.map((ur) => ({ id: ur.role.id, name: ur.role.name, code: ur.role.code }))
  }))

  const roleOptions: RoleOption[] = roles.map((role) => ({ id: role.id, name: role.name, code: role.code }))
  const departmentOptions: DepartmentOption[] = departments.map((dept) => ({ id: dept.id, name: dept.name }))

  const totalPages = Math.max(1, Math.ceil(userResult.total / pageSize))
  const buildHref = (targetPage: number): string => {
    const params = new URLSearchParams()
    if (keyword) params.set('keyword', keyword)
    params.set('page', String(targetPage))
    params.set('pageSize', String(pageSize))
    return `/system/users?${params.toString()}`
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">用户管理</h1>
        <p className="text-sm text-muted-foreground">新建后台账号、维护角色与账号状态，共 {userResult.total} 个用户</p>
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle>用户列表</CardTitle>
          <form action="/system/users" method="get" className="flex items-center gap-2">
            <input
              type="text"
              name="keyword"
              defaultValue={keyword ?? ''}
              placeholder="搜索用户名 / 姓名 / 邮箱"
              className="h-9 w-60 rounded-md border border-input bg-transparent px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
            <button
              type="submit"
              className="h-9 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              搜索
            </button>
          </form>
        </CardHeader>
        <CardContent className="space-y-4">
          <UserManager users={users} roles={roleOptions} departments={departmentOptions} />

          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>
              第 {page} / {totalPages} 页
            </span>
            <div className="flex items-center gap-2">
              {page > 1 ? (
                <Link href={buildHref(page - 1)} className="rounded-md border px-3 py-1 hover:bg-muted">
                  上一页
                </Link>
              ) : (
                <span className="cursor-not-allowed rounded-md border px-3 py-1 opacity-50">上一页</span>
              )}
              {page < totalPages ? (
                <Link href={buildHref(page + 1)} className="rounded-md border px-3 py-1 hover:bg-muted">
                  下一页
                </Link>
              ) : (
                <span className="cursor-not-allowed rounded-md border px-3 py-1 opacity-50">下一页</span>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
