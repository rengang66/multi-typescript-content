'use client'

import { useState, type FormEvent } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { signIn } from 'next-auth/react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

/** 登录失败的统一提示文案，不区分具体原因 */
const LOGIN_ERROR = '用户名或密码错误，或账号已被锁定'

/**
 * 校验登录成功后的回跳地址
 * 仅允许站内相对路径，避免被构造为开放重定向
 */
function resolveRedirect(next: string | null): string {
  if (!next) return '/dashboard'
  if (!next.startsWith('/') || next.startsWith('//')) return '/dashboard'
  return next
}

/** 登录表单：通过 next-auth 的 credentials provider 完成认证 */
export function LoginForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  /**
   * 提交登录
   * 限流与账号锁定由服务端负责，这里仅做表单提交与结果提示
   */
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    setError(null)
    setSubmitting(true)
    try {
      const result = await signIn('credentials', { username, password, redirect: false })
      if (!result || result.error) {
        setError(LOGIN_ERROR)
        return
      }
      router.push(resolveRedirect(searchParams.get('next')))
      router.refresh()
    } catch {
      // 异常细节不向界面抛露，统一提示失败文案
      setError(LOGIN_ERROR)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form className="space-y-4" onSubmit={handleSubmit}>
      <div className="space-y-2">
        <Label htmlFor="username">用户名</Label>
        <Input
          id="username"
          name="username"
          autoComplete="username"
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          placeholder="请输入用户名"
          required
          disabled={submitting}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="password">密码</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="请输入密码"
          required
          disabled={submitting}
        />
      </div>

      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      <Button type="submit" className="w-full" disabled={submitting}>
        {submitting ? '登录中…' : '登录'}
      </Button>
    </form>
  )
}
