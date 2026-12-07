'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { exportStatsAction } from '@/server/actions/stats'

/** 统计导出按钮：调用 Server Action 拿到 xlsx 的 base64，再由浏览器生成下载 */
export function ExportButton() {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  /** 触发导出并下载 xlsx 文件 */
  async function handleExport() {
    setLoading(true)
    setError(null)
    try {
      const result = await exportStatsAction()
      if (!result.ok) {
        setError(result.error)
        return
      }
      const binary = atob(result.data.base64)
      const bytes = new Uint8Array(binary.length)
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i)
      }
      const blob = new Blob([bytes], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = result.data.filename
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
    } catch {
      setError('导出失败，请稍后重试')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex items-center gap-2">
      {error && <span className="text-xs text-destructive">{error}</span>}
      <Button onClick={handleExport} disabled={loading} size="sm">
        {loading ? '导出中…' : '导出 Excel'}
      </Button>
    </div>
  )
}
