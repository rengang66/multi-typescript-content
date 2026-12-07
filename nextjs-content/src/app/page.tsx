import { redirect } from 'next/navigation'

/** 首页跳转仪表盘（未登录时由 middleware 拦截） */
export default function HomePage() {
  redirect('/dashboard')
}
