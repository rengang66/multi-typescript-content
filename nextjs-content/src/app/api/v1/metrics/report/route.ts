import { NextResponse, type NextRequest } from 'next/server'
import { authenticateApiRequest, hasScope } from '@/lib/api-auth'
import { metricReportSchema } from '@/lib/validators/misc'
import { reportMetric } from '@/server/services/public.service'
import { AppError } from '@/lib/errors'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** 开放 API：埋点上报（按天累加） */
export async function POST(req: NextRequest) {
  const auth = await authenticateApiRequest(req)
  if (!auth.ok) return NextResponse.json({ code: auth.code, message: auth.message }, { status: auth.status })
  if (!hasScope(auth.key, 'metrics:write')) {
    return NextResponse.json({ code: 'FORBIDDEN', message: '缺少 metrics:write 权限' }, { status: 403 })
  }

  try {
    const json = JSON.parse(auth.body || '{}') as unknown
    const data = metricReportSchema.parse(json)
    await reportMetric(data)
    return NextResponse.json({ ok: true })
  } catch (error) {
    if (error instanceof AppError) {
      return NextResponse.json({ code: error.code, message: error.message }, { status: error.status })
    }
    return NextResponse.json({ code: 'VALIDATION_ERROR', message: '参数校验失败' }, { status: 400 })
  }
}
