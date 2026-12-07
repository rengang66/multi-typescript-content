'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { deleteMediaAction } from '@/server/actions/media'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatDateTime } from '@/lib/utils'

/** 媒体列表项（客户端视图模型，时间已转 ISO 字符串） */
export interface MediaItemView {
  id: string
  originalName: string
  mimeType: string
  size: number
  url: string
  folder: string
  createdAt: string
}

export interface MediaManagerProps {
  items: MediaItemView[]
  total: number
  page: number
  pageSize: number
  folder: string
  keyword: string
}

/** 上传接口返回结构 */
interface UploadResponse {
  ok?: boolean
  data?: { id: string; url: string; mimeType: string; size: number }
  code?: string
  message?: string
  error?: string
}

/** 按 MIME 判断文件类型文案 */
function mediaKind(mime: string): '图片' | '视频' | '文档' {
  if (mime.startsWith('image/')) return '图片'
  if (mime.startsWith('video/')) return '视频'
  return '文档'
}

/**
 * 媒体库：上传（带进度）、网格展示、复制地址、删除与筛选分页
 */
export function MediaManager({ items, total, page, pageSize, folder, keyword }: MediaManagerProps) {
  const router = useRouter()
  const inputRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [deletingId, setDeletingId] = useState('')
  const [copiedUrl, setCopiedUrl] = useState('')
  const [filterFolder, setFilterFolder] = useState(folder)
  const [filterKeyword, setFilterKeyword] = useState(keyword)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  /** 上传所选文件（XHR 以便展示进度） */
  const handleUpload = () => {
    if (!file) {
      setError('请先选择要上传的文件')
      return
    }
    const formData = new FormData()
    formData.append('file', file)
    setUploading(true)
    setProgress(0)
    setError('')
    setMessage('')

    const xhr = new XMLHttpRequest()
    xhr.open('POST', '/api/upload')
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) setProgress(Math.round((event.loaded / event.total) * 100))
    }
    xhr.onerror = () => {
      setUploading(false)
      setError('上传失败，请检查网络后重试')
    }
    xhr.onload = () => {
      setUploading(false)
      let payload: UploadResponse = {}
      try {
        payload = JSON.parse(xhr.responseText) as UploadResponse
      } catch {
        payload = {}
      }
      if (xhr.status >= 200 && xhr.status < 300 && payload.ok) {
        setProgress(100)
        setMessage(`上传成功：${payload.data?.url ?? ''}`)
        setFile(null)
        if (inputRef.current) inputRef.current.value = ''
        router.refresh()
        return
      }
      setError(payload.message ?? payload.error ?? `上传失败（HTTP ${xhr.status}）`)
    }
    xhr.send(formData)
  }

  /** 删除媒体（被引用时展示服务端错误） */
  const handleDelete = async (item: MediaItemView) => {
    if (!window.confirm(`确认删除「${item.originalName}」？`)) return
    setDeletingId(item.id)
    setError('')
    setMessage('')
    try {
      const result = await deleteMediaAction({ id: item.id })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setMessage('删除成功')
      router.refresh()
    } finally {
      setDeletingId('')
    }
  }

  /** 复制文件地址 */
  const handleCopy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url)
      setCopiedUrl(url)
      window.setTimeout(() => setCopiedUrl(''), 2000)
    } catch {
      setError('复制失败，请手动复制地址')
    }
  }

  /** 应用文件夹/关键词筛选 */
  const applyFilter = () => {
    const params = new URLSearchParams()
    if (filterFolder.trim()) params.set('folder', filterFolder.trim())
    if (filterKeyword.trim()) params.set('keyword', filterKeyword.trim())
    router.push(`/media${params.toString() ? `?${params.toString()}` : ''}`)
  }

  /** 跳转指定页 */
  const goPage = (target: number) => {
    const params = new URLSearchParams()
    if (folder) params.set('folder', folder)
    if (keyword) params.set('keyword', keyword)
    if (target > 1) params.set('page', String(target))
    router.push(`/media${params.toString() ? `?${params.toString()}` : ''}`)
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>上传文件</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-72">
              <Label className="mb-1 block text-xs text-muted-foreground">选择文件</Label>
              <Input
                ref={inputRef}
                type="file"
                onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                disabled={uploading}
              />
            </div>
            <Button onClick={handleUpload} disabled={uploading || !file}>
              {uploading ? '上传中…' : '上传'}
            </Button>
            {file && !uploading && (
              <span className="text-xs text-muted-foreground">
                {file.name}（{(file.size / 1024).toFixed(1)} KB）
              </span>
            )}
          </div>

          {uploading && (
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div className="h-full bg-primary transition-all" style={{ width: `${progress}%` }} />
            </div>
          )}

          {error && <p className="text-sm text-destructive">{error}</p>}
          {message && <p className="text-sm text-emerald-600">{message}</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>文件列表</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(event) => {
              event.preventDefault()
              applyFilter()
            }}
          >
            <div className="w-48">
              <Label className="mb-1 block text-xs text-muted-foreground">文件夹</Label>
              <Input
                value={filterFolder}
                onChange={(event) => setFilterFolder(event.target.value)}
                placeholder="/"
              />
            </div>
            <div className="w-56">
              <Label className="mb-1 block text-xs text-muted-foreground">关键词</Label>
              <Input
                value={filterKeyword}
                onChange={(event) => setFilterKeyword(event.target.value)}
                placeholder="按原始文件名搜索"
              />
            </div>
            <Button type="submit" variant="secondary">
              筛选
            </Button>
          </form>

          {items.length === 0 && (
            <p className="py-10 text-center text-sm text-muted-foreground">暂无文件，先上传一个吧</p>
          )}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {items.map((item) => {
              const kind = mediaKind(item.mimeType)
              return (
                <div key={item.id} className="overflow-hidden rounded-lg border bg-card">
                  <div className="flex h-36 items-center justify-center bg-muted/40">
                    {kind === '图片' && (
                      <img src={item.url} alt={item.originalName} className="h-36 w-full object-cover" />
                    )}
                    {kind === '视频' && (
                      <video src={item.url} muted preload="metadata" className="h-36 w-full object-cover" />
                    )}
                    {kind === '文档' && <span className="text-sm text-muted-foreground">文档文件</span>}
                  </div>
                  <div className="space-y-2 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-medium" title={item.originalName}>
                        {item.originalName}
                      </span>
                      <Badge variant={kind === '图片' ? 'success' : kind === '视频' ? 'warning' : 'secondary'}>
                        {kind}
                      </Badge>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      <div>{(item.size / 1024).toFixed(1)} KB · {item.folder}</div>
                      <div>{formatDateTime(item.createdAt)}</div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" onClick={() => handleCopy(item.url)}>
                        {copiedUrl === item.url ? '已复制' : '复制 URL'}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive"
                        onClick={() => handleDelete(item)}
                        disabled={deletingId === item.id}
                      >
                        {deletingId === item.id ? '删除中…' : '删除'}
                      </Button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>

          <div className="flex items-center justify-between pt-2 text-sm text-muted-foreground">
            <span>
              第 {page} / {totalPages} 页，共 {total} 个文件
            </span>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => goPage(page - 1)}>
                上一页
              </Button>
              <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => goPage(page + 1)}>
                下一页
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
