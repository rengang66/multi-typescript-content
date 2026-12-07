import { requirePagePermission } from '@/lib/rbac'
import { listPermissions, listRolesWithPermissions } from '@/server/services/user.service'
import {
  RoleManager,
  type PermissionRow,
  type RoleRow
} from '@/components/system/role-manager'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export const dynamic = 'force-dynamic'

/** 角色权限页面：左侧角色列表 + 右侧权限矩阵 */
export default async function RolesPage() {
  await requirePagePermission('system:role:manage')

  const [roles, permissions] = await Promise.all([listRolesWithPermissions(), listPermissions()])

  const roleRows: RoleRow[] = roles.map((role) => ({
    id: role.id,
    name: role.name,
    code: role.code,
    description: role.description,
    permissionIds: role.permissions.map((rp) => rp.permissionId)
  }))

  const permissionRows: PermissionRow[] = permissions.map((permission) => ({
    id: permission.id,
    code: permission.code,
    name: permission.name,
    type: permission.type
  }))

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">角色权限</h1>
        <p className="text-sm text-muted-foreground">按角色勾选权限，保存后立即生效（权限缓存会同步清理）</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>权限矩阵</CardTitle>
        </CardHeader>
        <CardContent>
          <RoleManager roles={roleRows} permissions={permissionRows} />
        </CardContent>
      </Card>
    </div>
  )
}
