import type { Metadata } from 'next'
import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

export const metadata: Metadata = {
  title: '403 无权限访问 - nextjs-content'
}

/** 无权限页面：提示无权访问当前资源并提供返回仪表盘入口 */
export default function ForbiddenPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/40 px-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>403 无权限访问</CardTitle>
          <CardDescription>当前账号没有访问该页面的权限，请联系管理员分配权限</CardDescription>
        </CardHeader>
        <CardContent>
          <Link href="/dashboard" className={buttonVariants({ className: 'w-full' })}>
            返回仪表盘
          </Link>
        </CardContent>
      </Card>
    </div>
  )
}
