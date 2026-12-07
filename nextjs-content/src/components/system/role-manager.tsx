'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { saveRolePermissionsAction } from '@/server/actions/user'

export interface RoleRow {
  id: string
  name: string
  code: string
  description: string | null
  permissionIds: string[]
}

export interface PermissionRow {
  id: string
  code: string
  name: string
  type: string
}

export interface RoleManagerProps {
  roles: RoleRow[]
  permissions: PermissionRow[]
}

const TYPE_LABELS: Record<string, string> = {
  MENU: '菜单权限',
  BUTTON: '操作权限',
  API: '接口权限'
}

/** 角色权限矩阵：选择角色后勾选权限并保存 */
export function RoleManager({ roles, permissions }: RoleManagerProps) {
  const router = useRouter()
  const [activeRoleId, setActiveRoleId] = useState<string>(roles[0]?.id ?? '')
  const [selected, setSelected] = useState<string[]>(roles[0]?.permissionIds ?? [])
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const activeRole = roles.find((role) => role.id === activeRoleId) ?? null

  /** 切换当前编辑的角色并载入其权限 */
  function selectRole(role: RoleRow): void {
    setActiveRoleId(role.id)
    setSelected(role.permissionIds)
    setMessage(null)
    setError(null)
  }

  /** 勾选/取消单个权限 */
  function togglePermission(permissionId: string): void {
    setSelected((prev) =>
      prev.includes(permissionId) ? prev.filter((id) => id !== permissionId) : [...prev, permissionId]
    )
    setMessage(null)
    setError(null)
  }

  /** 保存当前角色的权限集合 */
  async function handleSave(): Promise<void> {
    if (!activeRoleId) return
    setSaving(true)
    setMessage(null)
    setError(null)
    try {
      const result = await saveRolePermissionsAction({ roleId: activeRoleId, permissionIds: selected })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setMessage('已生效')
      router.refresh()
    } catch {
      setError('保存失败，请稍后重试')
    } finally {
      setSaving(false)
    }
  }

  const groupedTypes = [...new Set(permissions.map((permission) => permission.type))]

  return (
    <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
      <div className="space-y-2">
        <p className="text-xs font-medium uppercase text-muted-foreground">角色列表</p>
        {roles.map((role) => (
          <button
            key={role.id}
            type="button"
            onClick={() => selectRole(role)}
            className={cn(
              'w-full rounded-md border px-3 py-2 text-left text-sm transition-colors',
              role.id === activeRoleId ? 'border-primary bg-primary/5 font-medium' : 'hover:bg-muted'
            )}
          >
            <span className="block">{role.name}</span>
            <span className="text-xs text-muted-foreground">{role.code}</span>
          </button>
        ))}
        {roles.length === 0 && <p className="text-sm text-muted-foreground">暂无角色</p>}
      </div>

      <div className="space-y-4">
        {activeRole ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold">
                  {activeRole.name}
                  <Badge variant="secondary" className="ml-2">
                    {activeRole.code}
                  </Badge>
                </h3>
                <p className="text-xs text-muted-foreground">
                  {activeRole.description ?? '暂无角色描述'} · 已选 {selected.length} / {permissions.length} 项
                </p>
              </div>
              <div className="flex items-center gap-2">
                {message && <span className="text-xs text-emerald-600">{message}</span>}
                {error && <span className="text-xs text-destructive">{error}</span>}
                <Button size="sm" onClick={handleSave} disabled={saving}>
                  {saving ? '保存中…' : '保存权限'}
                </Button>
              </div>
            </div>

            <div className="space-y-4">
              {groupedTypes.map((type) => (
                <div key={type} className="space-y-2 rounded-md border p-3">
                  <p className="text-xs font-medium text-muted-foreground">{TYPE_LABELS[type] ?? type}</p>
                  <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                    {permissions
                      .filter((permission) => permission.type === type)
                      .map((permission) => (
                        <label key={permission.id} className="flex items-start gap-2 text-sm">
                          <input
                            type="checkbox"
                            className="mt-1"
                            checked={selected.includes(permission.id)}
                            onChange={() => togglePermission(permission.id)}
                          />
                          <span>
                            <span className="block">{permission.name}</span>
                            <span className="text-xs text-muted-foreground">{permission.code}</span>
                          </span>
                        </label>
                      ))}
                  </div>
                </div>
              ))}
              {permissions.length === 0 && <p className="text-sm text-muted-foreground">暂无权限字典</p>}
            </div>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">请先在左侧选择角色</p>
        )}
      </div>
    </div>
  )
}
