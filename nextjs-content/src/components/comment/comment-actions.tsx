'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  approveCommentAction,
  deleteCommentAction,
  rejectCommentAction,
  replyCommentAction
} from '@/server/actions/comment'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'

export interface CommentActionsProps {
  commentId: string
  contentId: string
  status: string
}

/**
 * 评论操作区：通过 / 驳回 / 删除（二次确认）/ 管理员回复
 */
export function CommentActions({ commentId, contentId, status }: CommentActionsProps) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [replying, setReplying] = useState(false)
  const [replyBody, setReplyBody] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  /** 统一执行审核类操作 */
  const moderate = async (action: 'approve' | 'reject' | 'delete') => {
    if (action === 'delete' && !window.confirm('确认删除该评论？')) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const result =
        action === 'approve'
          ? await approveCommentAction({ id: commentId })
          : action === 'reject'
            ? await rejectCommentAction({ id: commentId })
            : await deleteCommentAction({ id: commentId })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setMessage(action === 'delete' ? '已删除' : action === 'approve' ? '已通过' : '已驳回')
      router.refresh()
    } finally {
      setBusy(false)
    }
  }

  /** 提交管理员回复 */
  const handleReply = async () => {
    const body = replyBody.trim()
    if (!body) {
      setError('回复内容不能为空')
      return
    }
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const result = await replyCommentAction({ contentId, parentId: commentId, body })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setMessage('回复成功')
      setReplyBody('')
      setReplying(false)
      router.refresh()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1">
        <Button size="sm" variant="ghost" onClick={() => moderate('approve')} disabled={busy || status === 'APPROVED'}>
          通过
        </Button>
        <Button size="sm" variant="ghost" onClick={() => moderate('reject')} disabled={busy || status === 'REJECTED'}>
          驳回
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setReplying((prev) => !prev)} disabled={busy}>
          {replying ? '取消回复' : '回复'}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="text-destructive"
          onClick={() => moderate('delete')}
          disabled={busy}
        >
          删除
        </Button>
      </div>

      {replying && (
        <div className="space-y-2">
          <Textarea
            value={replyBody}
            onChange={(event) => setReplyBody(event.target.value)}
            placeholder="以管理员身份回复该评论"
            maxLength={1000}
            className="min-h-[60px]"
          />
          <Button size="sm" onClick={handleReply} disabled={busy}>
            提交回复
          </Button>
        </div>
      )}

      {error && <p className="text-xs text-destructive">{error}</p>}
      {message && <p className="text-xs text-emerald-600">{message}</p>}
    </div>
  )
}
