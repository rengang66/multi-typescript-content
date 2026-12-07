import { redirect } from 'next/navigation'
import { getPermissionSet, getSessionUser } from '@/lib/rbac'
import { Sidebar } from '@/components/layout/sidebar'
import { Topbar } from '@/components/layout/topbar'

export const dynamic = 'force-dynamic'

/** 后台整体布局：登录态 + 侧边栏权限过滤 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser()
  if (!user) redirect('/login')
  const permissions = [...(await getPermissionSet(user.id))]

  return (
    <div className="min-h-screen bg-muted/20">
      <Sidebar permissions={permissions} />
      <div className="lg:pl-56">
        <Topbar userName={user.name ?? '未命名用户'} />
        <main className="mx-auto max-w-7xl p-6">{children}</main>
      </div>
    </div>
  )
}
