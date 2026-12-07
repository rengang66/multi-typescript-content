import type { Metadata } from 'next'
import { Suspense } from 'react'
import { LoginForm } from '@/components/auth/login-form'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

export const metadata: Metadata = {
  title: '登录 - nextjs-content'
}

/** 登录页：渲染客户端登录表单（表单内使用 useSearchParams，需 Suspense 边界） */
export default function LoginPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>登录</CardTitle>
        <CardDescription>请输入用户名与密码进入内容管理系统</CardDescription>
      </CardHeader>
      <CardContent>
        <Suspense fallback={<p className="text-sm text-muted-foreground">加载中…</p>}>
          <LoginForm />
        </Suspense>
      </CardContent>
    </Card>
  )
}
