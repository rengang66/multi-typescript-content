'use client'

import { useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

/** 全局错误边界所需的入参 */
export interface ErrorPageProps {
  error: Error & { digest?: string }
  reset: () => void
}

/** 路由级错误边界：仅展示友好文案与重试按钮，不向用户暴露堆栈 */
export default function ErrorPage({ error, reset }: ErrorPageProps) {
  // 仅在浏览器控制台记录错误摘要，便于排查；界面不展示技术细节
  useEffect(() => {
    console.error('页面渲染出错：', error.message)
  }, [error])

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/40 px-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>页面出错了</CardTitle>
          <CardDescription>页面加载过程中出现异常，请重试或稍后再访问</CardDescription>
        </CardHeader>
        <CardContent>
          <Button type="button" className="w-full" onClick={reset}>
            重试
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
