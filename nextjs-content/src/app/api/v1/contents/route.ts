import { NextResponse, type NextRequest } from 'next/server'
import { authenticateApiRequest, hasScope } from '@/lib/api-auth'
import { listPublishedContents } from '@/server/services/public.service'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** 开放 API：已发布内容列表 */
export async function GET(req: NextRequest) {
  const auth = await authenticateApiRequest(req)
  if (!auth.ok) return NextResponse.json({ code: auth.code, message: auth.message }, { status: auth.status })
  if (!hasScope(auth.key, 'content:read')) {
    return NextResponse.json({ code: 'FORBIDDEN', message: '缺少 content:read 权限' }, { status: 403 })
  }

  const url = new URL(req.url)
  const page = Math.max(1, Number(url.searchParams.get('page')) || 1)
  const pageSize = Math.min(50, Math.max(1, Number(url.searchParams.get('pageSize')) || 10))
  const data = await listPublishedContents({
    category: url.searchParams.get('category') ?? undefined,
    tag: url.searchParams.get('tag') ?? undefined,
    keyword: url.searchParams.get('keyword') ?? undefined,
    page,
    pageSize
  })

  const etag = `W/"list-${page}-${pageSize}-${data.total}"`
  if (req.headers.get('if-none-match') === etag) {
    return new NextResponse(null, { status: 304 })
  }
  return NextResponse.json(data, {
    headers: { 'Cache-Control': 'public, max-age=60', ETag: etag }
  })
}
