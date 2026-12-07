import { NextResponse } from 'next/server'
import { getSessionUser } from '@/lib/rbac'
import { unreadCount } from '@/server/services/notify.service'

export const dynamic = 'force-dynamic'

/** 顶栏未读通知数（30 秒轮询） */
export async function GET() {
  const user = await getSessionUser()
  if (!user) return NextResponse.json({ code: 'UNAUTHORIZED', message: '请先登录' }, { status: 401 })
  const count = await unreadCount(user.id)
  return NextResponse.json({ ok: true, data: { count } })
}
