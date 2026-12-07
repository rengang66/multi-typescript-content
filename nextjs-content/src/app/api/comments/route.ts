import { NextResponse, type NextRequest } from 'next/server'
import { commentRateLimiter } from '@/lib/rate-limit'
import { commentSubmitSchema } from '@/lib/validators/misc'
import { submitComment } from '@/server/services/comment.service'
import { AppError } from '@/lib/errors'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** 前台评论提交（公开接口，默认进入待审核） */
export async function POST(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
  if (!commentRateLimiter.allow(ip)) {
    return NextResponse.json({ code: 'RATE_LIMITED', message: '提交过于频繁，请稍后再试' }, { status: 429 })
  }
  try {
    const json = (await req.json()) as unknown
    const data = commentSubmitSchema.parse(json)
    const comment = await submitComment({
      contentId: data.contentId,
      nickname: data.nickname,
      email: data.email || undefined,
      body: data.body,
      parentId: data.parentId
    })
    return NextResponse.json({ ok: true, data: { id: comment.id, status: comment.status } })
  } catch (error) {
    if (error instanceof AppError) {
      return NextResponse.json({ code: error.code, message: error.message }, { status: error.status })
    }
    return NextResponse.json({ code: 'VALIDATION_ERROR', message: '评论提交失败，请检查参数' }, { status: 400 })
  }
}
