'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { assignRolesAction, createUserAction, disableUserAction } from '@/server/actions/user'

export interface RoleOption {
  id: string
  name: string
  code: string
}

export interface DepartmentOption {
  id: string
  name: string
}

export interface UserRow {
  id: string
  username: string
  realName: string | null
  email: string | null
  status: string
  createdAt: string
  roles: RoleOption[]
}

export interface UserManagerProps {
  users: UserRow[]
  roles: RoleOption[]
  departments: DepartmentOption[]
}

interface CreateFormState {
  username: string
  password: string
  realName: string
  email: string
  departmentId: string
  roleIds: string[]
}

const EMPTY_FORM: CreateFormState = {
  username: '',
  password: '',
  realName: '',
  email: '',
  departmentId: '',
  roleIds: []
}

/** 用户管理：新建用户、禁用账号、分配角色 */
export function UserManager({ users, roles, departments }: UserManagerProps) {
  const router = useRouter()
  const [form, setForm] = useState<CreateFormState>(EMPTY_FORM)
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [assignTarget, setAssignTarget] = useState<UserRow | null>(null)
  const [assignRoleIds, setAssignRoleIds] = useState<string[]>([])
  const [assigning, setAssigning] = useState(false)

  /** 切换新建表单中的角色勾选 */
  function toggleFormRole(roleId: string): void {
    setForm((prev) => ({
      ...prev,
      roleIds: prev.roleIds.includes(roleId)
        ? prev.roleIds.filter((id) => id !== roleId)
        : [...prev.roleIds, roleId]
    }))
  }

  /** 提交新建用户 */
  async function handleCreate(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    setSubmitting(true)
    setError(null)
    setMessage(null)
    try {
      const result = await createUserAction({
        username: form.username.trim(),
        password: form.password,
        realName: form.realName.trim() || undefined,
        email: form.email.trim() || undefined,
        departmentId: form.departmentId || undefined,
        roleIds: form.roleIds
      })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setMessage(`用户「${form.username.trim()}」创建成功，首次登录需修改密码`)
      setForm(EMPTY_FORM)
      router.refresh()
    } catch {
      setError('创建失败，请稍后重试')
    } finally {
      setSubmitting(false)
    }
  }

  /** 禁用用户 */
  async function handleDisable(user: UserRow): Promise<void> {
    if (!window.confirm(`确认禁用用户「${user.username}」？禁用后其在线会话将立即失效。`)) return
    setError(null)
    setMessage(null)
    try {
      const result = await disableUserAction({ id: user.id })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setMessage(`用户「${user.username}」已禁用`)
      router.refresh()
    } catch {
      setError('操作失败，请稍后重试')
    }
  }

  /** 打开角色分配面板 */
  function openAssign(user: UserRow): void {
    setAssignTarget(user)
    setAssignRoleIds(user.roles.map((role) => role.id))
    setError(null)
    setMessage(null)
  }

  /** 切换分配面板中的角色勾选 */
  function toggleAssignRole(roleId: string): void {
    setAssignRoleIds((prev) =>
      prev.includes(roleId) ? prev.filter((id) => id !== roleId) : [...prev, roleId]
    )
  }

  /** 保存角色分配 */
  async function handleAssign(): Promise<void> {
    if (!assignTarget) return
    setAssigning(true)
    setError(null)
    setMessage(null)
    try {
      const result = await assignRolesAction({ userId: assignTarget.id, roleIds: assignRoleIds })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setMessage(`用户「${assignTarget.username}」角色已更新`)
      setAssignTarget(null)
      router.refresh()
    } catch {
      setError('保存失败，请稍后重试')
    } finally {
      setAssigning(false)
    }
  }

  return (
    <div className="space-y-6">
      {(message || error) && (
        <div
          className={
            error
              ? 'rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive'
              : 'rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700'
          }
        >
          {error ?? message}
        </div>
      )}

      <form onSubmit={handleCreate} className="space-y-4 rounded-md border p-4">
        <h3 className="text-sm font-semibold">新建用户</h3>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="space-y-1.5">
            <Label htmlFor="username">用户名 *</Label>
            <Input
              id="username"
              value={form.username}
              onChange={(e) => setForm((prev) => ({ ...prev, username: e.target.value }))}
              placeholder="字母/数字/下划线"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password">初始密码 *</Label>
            <Input
              id="password"
              type="password"
              value={form.password}
              onChange={(e) => setForm((prev) => ({ ...prev, password: e.target.value }))}
              placeholder="至少 8 位"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="realName">姓名</Label>
            <Input
              id="realName"
              value={form.realName}
              onChange={(e) => setForm((prev) => ({ ...prev, realName: e.target.value }))}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="email">邮箱</Label>
            <Input
              id="email"
              type="email"
              value={form.email}
              onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="departmentId">部门</Label>
            <Select
              id="departmentId"
              value={form.departmentId}
              onChange={(e) => setForm((prev) => ({ ...prev, departmentId: e.target.value }))}
            >
              <option value="">未指定</option>
              {departments.map((dept) => (
                <option key={dept.id} value={dept.id}>
                  {dept.name}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label>角色</Label>
          <div className="flex flex-wrap gap-4">
            {roles.map((role) => (
              <label key={role.id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.roleIds.includes(role.id)}
                  onChange={() => toggleFormRole(role.id)}
                />
                {role.name}
                <span className="text-xs text-muted-foreground">{role.code}</span>
              </label>
            ))}
            {roles.length === 0 && <span className="text-sm text-muted-foreground">暂无角色可选</span>}
          </div>
        </div>

        <Button type="submit" disabled={submitting}>
          {submitting ? '提交中…' : '创建用户'}
        </Button>
      </form>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>用户名</TableHead>
            <TableHead>姓名</TableHead>
            <TableHead>邮箱</TableHead>
            <TableHead>角色</TableHead>
            <TableHead>状态</TableHead>
            <TableHead>创建时间</TableHead>
            <TableHead>操作</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {users.map((user) => (
            <TableRow key={user.id}>
              <TableCell className="font-medium">{user.username}</TableCell>
              <TableCell>{user.realName ?? '-'}</TableCell>
              <TableCell className="text-muted-foreground">{user.email ?? '-'}</TableCell>
              <TableCell>
                <div className="flex flex-wrap gap-1">
                  {user.roles.length === 0 && <span className="text-xs text-muted-foreground">未分配</span>}
                  {user.roles.map((role) => (
                    <Badge key={role.id} variant="secondary">
                      {role.name}
                    </Badge>
                  ))}
                </div>
              </TableCell>
              <TableCell>
                <Badge variant={user.status === 'ACTIVE' ? 'success' : 'destructive'}>
                  {user.status === 'ACTIVE' ? '启用' : '已禁用'}
                </Badge>
              </TableCell>
              <TableCell className="text-muted-foreground">{user.createdAt}</TableCell>
              <TableCell>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="outline" onClick={() => openAssign(user)}>
                    分配角色
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={user.status !== 'ACTIVE'}
                    onClick={() => handleDisable(user)}
                  >
                    禁用
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
          {users.length === 0 && (
            <TableRow>
              <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                暂无用户
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>

      {assignTarget && (
        <div className="space-y-3 rounded-md border p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">为「{assignTarget.username}」分配角色</h3>
            <Button size="sm" variant="ghost" onClick={() => setAssignTarget(null)}>
              取消
            </Button>
          </div>
          <div className="flex flex-wrap gap-4">
            {roles.map((role) => (
              <label key={role.id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={assignRoleIds.includes(role.id)}
                  onChange={() => toggleAssignRole(role.id)}
                />
                {role.name}
                <span className="text-xs text-muted-foreground">{role.code}</span>
              </label>
            ))}
          </div>
          <Button size="sm" onClick={handleAssign} disabled={assigning}>
            {assigning ? '保存中…' : '保存角色'}
          </Button>
        </div>
      )}
    </div>
  )
}
