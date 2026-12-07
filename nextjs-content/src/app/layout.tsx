import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'nextjs-content 内容管理系统',
  description: '基于 Next.js + Prisma + SQLite 的内容管理系统'
}

/** 根布局 */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  )
}
