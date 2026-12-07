import NextAuth from 'next-auth'
import { NextResponse } from 'next/server'
import authConfig from '@/auth.config'

const { auth } = NextAuth(authConfig)

/**
 * 统一登录守卫：
 * - 内部 API 未登录返回 401 JSON
 * - 页面未登录跳转 /login
 * - 首登未改密强制跳转 /change-password
 */
export default auth((req) => {
  const { nextUrl } = req
  const pathname = nextUrl.pathname
  const isApi = pathname.startsWith('/api')

  if (!req.auth) {
    if (isApi) {
      return NextResponse.json({ code: 'UNAUTHORIZED', message: '请先登录' }, { status: 401 })
    }
    const loginUrl = new URL('/login', nextUrl.origin)
    loginUrl.searchParams.set('next', pathname)
    return NextResponse.redirect(loginUrl)
  }

  if (req.auth.user?.mustChangePwd && pathname !== '/change-password' && !isApi) {
    return NextResponse.redirect(new URL('/change-password', nextUrl.origin))
  }

  return NextResponse.next()
})

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/content/:path*',
    '/audit/:path*',
    '/category/:path*',
    '/media/:path*',
    '/recommend/:path*',
    '/comment/:path*',
    '/stats/:path*',
    '/system/:path*',
    '/change-password',
    '/api/upload',
    '/api/notifications/:path*'
  ]
}
