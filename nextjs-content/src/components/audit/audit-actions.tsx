'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { auditPassAction, auditRejectAction } from '@/server/actions/audit'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'

export interface AuditActionsProps {
  contentId: string
}

/**
 * 审核操作区：通过 / 驳回（驳回必须填写原因），操作成功后刷新列表
 */
export function AuditActions({ contentId }: AuditActionsProps) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  /** 审核通过 */
  const handlePass = async () => {
    setError('')
    setMessage('')
    setBusy(true)
    try {
      const result = await auditPassAction({ contentId })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setMessage(result.data.nextStep ? `已通过，流转至第 ${result.data.nextStep} 步` : '已通过终审')
      router.refresh()
    } finally {
      setBusy(false)
    }
  }

  /** 提交驳回（原因必填） */
  const handleReject = async () => {
    const comment = reason.trim()
    if (!comment) {
      setError('驳回必须填写原因')
      return
    }
    setError('')
    setMessage('')
    setBusy(true)
    try {
      const result = await auditRejectAction({ contentId, comment })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setMessage('已驳回')
      setRejecting(false)
      setReason('')
      router.refresh()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={handlePass} disabled={busy}>
          通过
        </Button>
        <Button
          size="sm"
          variant={rejecting ? 'secondary' : 'destructive'}
          onClick={() => {
            setRejecting((prev) => !prev)
            setError('')
            setMessage('')
          }}
          disabled={busy}
        >
          {rejecting ? '取消驳回' : '驳回'}
        </Button>
      </div>

      {rejecting && (
        <div className="space-y-2">
          <Textarea
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="请填写驳回原因（必填）"
            maxLength={500}
            className="min-h-[60px]"
          />
          <Button size="sm" variant="destructive" onClick={handleReject} disabled={busy}>
            确认驳回
          </Button>
        </div>
      )}

      {error && <p className="text-xs text-destructive">{error}</p>}
      {message && <p className="text-xs text-emerald-600">{message}</p>}
    </div>
  )
}
