'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'

export interface NavItem {
  href: string
  label: string
  permission: string
  icon?: string
}

export interface SidebarProps {
  permissions: string[]
}

const NAV_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: '工作台',
    items: [{ href: '/dashboard', label: '仪表盘', permission: '' }]
  },
  {
    title: '内容',
    items: [
      { href: '/content', label: '内容管理', permission: 'content:article:view' },
      { href: '/audit', label: '审核工作台', permission: 'content:article:audit' },
      { href: '/category', label: '栏目管理', permission: 'category:manage' },
      { href: '/media', label: '媒体库', permission: 'media:manage' },
      { href: '/recommend', label: '推荐位', permission: 'recommend:manage' },
      { href: '/comment', label: '评论管理', permission: 'comment:manage' }
    ]
  },
  {
    title: '数据',
    items: [{ href: '/stats', label: '统计看板', permission: 'stats:view' }]
  },
  {
    title: '系统',
    items: [
      { href: '/system/users', label: '用户管理', permission: 'system:user:manage' },
      { href: '/system/roles', label: '角色权限', permission: 'system:role:manage' },
      { href: '/system/models', label: '内容模型', permission: 'model:manage' },
      { href: '/system/workflow', label: '审核流程', permission: 'system:workflow:manage' },
      { href: '/system/sensitive-words', label: '敏感词', permission: 'system:sensitive:manage' },
      { href: '/system/config', label: '系统配置', permission: 'system:config:manage' },
      { href: '/system/logs', label: '操作日志', permission: 'system:log:view' }
    ]
  }
]

/** 侧边栏：按权限过滤菜单 */
export function Sidebar({ permissions }: SidebarProps) {
  const pathname = usePathname()
  const has = (code: string) => !code || permissions.includes('*') || permissions.includes(code)

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-56 flex-col border-r bg-white lg:flex">
      <div className="flex h-14 items-center border-b px-5">
        <Link href="/dashboard" className="text-base font-semibold">
          nextjs-content
        </Link>
      </div>
      <nav className="flex-1 space-y-4 overflow-y-auto p-3">
        {NAV_GROUPS.map((group) => {
          const items = group.items.filter((item) => has(item.permission))
          if (items.length === 0) return null
          return (
            <div key={group.title}>
              <div className="px-2 pb-1 text-xs font-medium uppercase text-muted-foreground">{group.title}</div>
              <div className="space-y-1">
                {items.map((item) => {
                  const active = pathname === item.href || pathname.startsWith(`${item.href}/`)
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={cn(
                        'block rounded-md px-3 py-2 text-sm transition-colors',
                        active ? 'bg-primary text-primary-foreground' : 'text-foreground hover:bg-muted'
                      )}
                    >
                      {item.label}
                    </Link>
                  )
                })}
              </div>
            </div>
          )
        })}
      </nav>
    </aside>
  )
}
