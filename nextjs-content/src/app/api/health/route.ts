import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'

export const dynamic = 'force-dynamic'

/** 健康检查：DB 可用返回 200 */
export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`
    return NextResponse.json({ status: 'ok', db: 'ok', time: new Date().toISOString() })
  } catch {
    return NextResponse.json({ status: 'error', db: 'unavailable' }, { status: 503 })
  }
}
