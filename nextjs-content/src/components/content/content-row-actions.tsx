'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Button, buttonVariants } from '@/components/ui/button'
import { copyContentAction, deleteContentAction, submitForAuditAction } from '@/server/actions/content'
import { offlineAction, publishNowAction } from '@/server/actions/publish'

/** 行操作所需权限 */
export interface ContentRowPermissions {
  view: boolean
  update: boolean
  delete: boolean
  publish: boolean
  create: boolean
}

export interface ContentRowActionsProps {
  id: string
  status: string
  permissions: ContentRowPermissions
  /** stack：竖排按钮（编辑页侧栏使用） */
  layout?: 'row' | 'stack'
}

/** Action 调用结果（结构由服务端统一返回） */
type ActionOutcome = { ok: true; data: unknown } | { ok: false; error: string; code?: string }

/** 内容行操作：编辑 / 版本 / 提交审核 / 发布 / 下线 / 复制 / 删除 */
export function ContentRowActions({ id, status, permissions, layout = 'row' }: ContentRowActionsProps) {
  const router = useRouter()
  const [pending, setPending] = useState<string | null>(null)

  /** 统一执行 Action：失败弹窗提示，成功后刷新列表 */
  async function run(key: string, action: () => Promise<ActionOutcome>) {
    setPending(key)
    try {
      const result = await action()
      if (!result.ok) {
        window.alert(result.error)
        return
      }
      router.refresh()
    } catch {
      window.alert('操作失败，请稍后重试')
    } finally {
      setPending(null)
    }
  }

  /** 删除前二次确认 */
  function handleDelete() {
    if (!window.confirm('确认删除该内容？删除后将从列表中移除。')) return
    void run('delete', () => deleteContentAction({ id }))
  }

  const canSubmitAudit = permissions.create && (status === 'DRAFT' || status === 'REJECTED')
  const canPublish = permissions.publish && (status === 'APPROVED' || status === 'OFFLINE')
  const canOffline = permissions.publish && status === 'PUBLISHED'

  return (
    <div className={layout === 'stack' ? 'flex flex-col gap-2' : 'flex flex-wrap items-center justify-end gap-1'}>
      {permissions.update && (
        <Link href={`/content/${id}/edit`} className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
          编辑
        </Link>
      )}
      {permissions.view && (
        <Link href={`/content/${id}/versions`} className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
          版本
        </Link>
      )}
      {canSubmitAudit && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={pending !== null}
          onClick={() => void run('audit', () => submitForAuditAction({ id }))}
        >
          提交审核
        </Button>
      )}
      {canPublish && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={pending !== null}
          onClick={() => void run('publish', () => publishNowAction({ contentId: id }))}
        >
          发布
        </Button>
      )}
      {canOffline && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={pending !== null}
          onClick={() => void run('offline', () => offlineAction({ contentId: id }))}
        >
          下线
        </Button>
      )}
      {permissions.create && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={pending !== null}
          onClick={() => void run('copy', () => copyContentAction({ id }))}
        >
          复制
        </Button>
      )}
      {permissions.delete && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="text-destructive hover:text-destructive"
          disabled={pending !== null}
          onClick={handleDelete}
        >
          删除
        </Button>
      )}
    </div>
  )
}
