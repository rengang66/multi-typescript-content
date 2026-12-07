import { NextResponse, type NextRequest } from 'next/server'
import { authenticateApiRequest, hasScope } from '@/lib/api-auth'
import { AppError } from '@/lib/errors'
import { getPublishedContent } from '@/server/services/public.service'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** 开放 API：内容详情（仅已发布） */
export async function GET(req: NextRequest, ctx: { params: { id: string } }) {
  const auth = await authenticateApiRequest(req)
  if (!auth.ok) return NextResponse.json({ code: auth.code, message: auth.message }, { status: auth.status })
  if (!hasScope(auth.key, 'content:read')) {
    return NextResponse.json({ code: 'FORBIDDEN', message: '缺少 content:read 权限' }, { status: 403 })
  }

  try {
    const data = await getPublishedContent(ctx.params.id)
    const etag = `W/"content-${data.id}-${new Date(data.updatedAt).getTime()}"`
    if (req.headers.get('if-none-match') === etag) return new NextResponse(null, { status: 304 })
    return NextResponse.json(data, { headers: { 'Cache-Control': 'public, max-age=60', ETag: etag } })
  } catch (error) {
    if (error instanceof AppError) {
      return NextResponse.json({ code: error.code, message: error.message }, { status: error.status })
    }
    return NextResponse.json({ code: 'INTERNAL_ERROR', message: '服务异常' }, { status: 500 })
  }
}
