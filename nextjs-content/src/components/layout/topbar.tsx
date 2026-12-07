'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { logoutAction } from '@/server/actions/auth'

export interface TopbarProps {
  userName: string
}

/** 顶栏：未读通知轮询 + 退出登录 */
export function Topbar({ userName }: TopbarProps) {
  const [unread, setUnread] = useState(0)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const res = await fetch('/api/notifications/unread-count', { cache: 'no-store' })
        if (!res.ok) return
        const json = (await res.json()) as { data?: { count?: number } }
        if (!cancelled) setUnread(json.data?.count ?? 0)
      } catch {
        // 网络异常时保持上一次数值
      }
    }
    void load()
    const timer = setInterval(load, 30_000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [])

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b bg-white px-6">
      <div className="text-sm text-muted-foreground">内容管理系统</div>
      <div className="flex items-center gap-4 text-sm">
        <Link href="/audit" className="relative text-muted-foreground hover:text-foreground">
          通知
          {unread > 0 && (
            <span className="ml-1 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-destructive px-1 text-[11px] text-white">
              {unread > 99 ? '99+' : unread}
            </span>
          )}
        </Link>
        <Link href="/change-password" className="text-muted-foreground hover:text-foreground">
          修改密码
        </Link>
        <span className="text-foreground">{userName}</span>
        <form action={logoutAction}>
          <button type="submit" className="text-muted-foreground hover:text-destructive">
            退出
          </button>
        </form>
      </div>
    </header>
  )
}
