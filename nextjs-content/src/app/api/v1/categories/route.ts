import { NextResponse, type NextRequest } from 'next/server'
import { authenticateApiRequest, hasScope } from '@/lib/api-auth'
import { listPublicCategories } from '@/server/services/public.service'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** 开放 API：栏目树 */
export async function GET(req: NextRequest) {
  const auth = await authenticateApiRequest(req)
  if (!auth.ok) return NextResponse.json({ code: auth.code, message: auth.message }, { status: auth.status })
  if (!hasScope(auth.key, 'content:read')) {
    return NextResponse.json({ code: 'FORBIDDEN', message: '缺少 content:read 权限' }, { status: 403 })
  }
  const data = await listPublicCategories()
  return NextResponse.json(data, { headers: { 'Cache-Control': 'public, max-age=60' } })
}
