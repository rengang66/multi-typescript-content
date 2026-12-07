'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { changePasswordAction } from '@/server/actions/user'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

/** 新密码最小长度 */
const MIN_PASSWORD_LENGTH = 8

/** 修改密码表单：提交至 changePasswordAction，成功后跳转仪表盘 */
export function ChangePasswordForm() {
  const router = useRouter()
  const [oldPassword, setOldPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [succeeded, setSucceeded] = useState(false)

  // 修改成功后短暂展示提示，再跳转仪表盘并刷新服务端状态
  useEffect(() => {
    if (!succeeded) return
    const timer = setTimeout(() => {
      router.push('/dashboard')
      router.refresh()
    }, 800)
    return () => clearTimeout(timer)
  }, [succeeded, router])

  /** 提交修改密码请求 */
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    setError(null)
    setMessage(null)

    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      setError(`新密码至少 ${MIN_PASSWORD_LENGTH} 位`)
      return
    }
    if (newPassword !== confirmPassword) {
      setError('两次输入的新密码不一致')
      return
    }

    setSubmitting(true)
    try {
      const result = await changePasswordAction({ oldPassword, newPassword, confirmPassword })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setMessage('密码修改成功，正在跳转…')
      setSucceeded(true)
    } catch {
      // 异常细节不向界面抛露，统一提示失败文案
      setError('修改失败，请稍后重试')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form className="space-y-4" onSubmit={handleSubmit}>
      <div className="space-y-2">
        <Label htmlFor="oldPassword">原密码</Label>
        <Input
          id="oldPassword"
          name="oldPassword"
          type="password"
          autoComplete="current-password"
          value={oldPassword}
          onChange={(event) => setOldPassword(event.target.value)}
          placeholder="请输入原密码"
          required
          disabled={submitting}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="newPassword">新密码</Label>
        <Input
          id="newPassword"
          name="newPassword"
          type="password"
          autoComplete="new-password"
          value={newPassword}
          onChange={(event) => setNewPassword(event.target.value)}
          placeholder={`至少 ${MIN_PASSWORD_LENGTH} 位`}
          required
          minLength={MIN_PASSWORD_LENGTH}
          disabled={submitting}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="confirmPassword">确认新密码</Label>
        <Input
          id="confirmPassword"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          placeholder="请再次输入新密码"
          required
          minLength={MIN_PASSWORD_LENGTH}
          disabled={submitting}
        />
      </div>

      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}
      {message && <p className="rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">{message}</p>}

      <Button type="submit" className="w-full" disabled={submitting || succeeded}>
        {submitting ? '提交中…' : '确认修改'}
      </Button>
    </form>
  )
}
