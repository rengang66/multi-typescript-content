'use client'

import { useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import type { FieldDef } from '@/lib/validators/model'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'

export interface DynamicFieldProps {
  field: FieldDef
  value: unknown
  onChange: (value: unknown) => void
  disabled?: boolean
}

/** 上传接口返回结构 */
interface UploadResponse {
  ok?: boolean
  data?: { id: string; url: string }
  message?: string
  code?: string
}

/** 把任意字段值转为输入框可用的字符串 */
function toText(value: unknown): string {
  if (value === undefined || value === null) return ''
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  return ''
}

/** 上传单个文件到媒体库，返回可访问地址 */
async function uploadFile(file: File): Promise<{ url: string; id: string }> {
  const form = new FormData()
  form.append('file', file)
  const response = await fetch('/api/upload', { method: 'POST', body: form })
  const json = (await response.json()) as UploadResponse
  const data = json.data
  if (!response.ok || !json.ok || !data) {
    throw new Error(json.message ?? '上传失败')
  }
  return { url: data.url, id: data.id }
}

/** 模型动态字段控件：按字段类型渲染对应输入组件 */
export function DynamicField({ field, value, onChange, disabled }: DynamicFieldProps) {
  const inputId = `extra-${field.key}`
  const fileRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')

  /** 选择文件后上传并回填 URL */
  async function handleUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setUploading(true)
    setError('')
    try {
      const uploaded = await uploadFile(file)
      onChange(uploaded.url)
    } catch (err) {
      setError(err instanceof Error ? err.message : '上传失败')
    } finally {
      setUploading(false)
    }
  }

  const label = (
    <Label htmlFor={inputId}>
      {field.label}
      {field.required && <span className="ml-1 text-destructive">*</span>}
    </Label>
  )

  let control: ReactNode

  switch (field.type) {
    case 'textarea':
      control = (
        <Textarea
          id={inputId}
          value={toText(value)}
          onChange={(e) => onChange(e.target.value)}
          rows={4}
          disabled={disabled}
        />
      )
      break
    case 'richtext':
      control = (
        <Textarea
          id={inputId}
          value={toText(value)}
          onChange={(e) => onChange(e.target.value)}
          rows={6}
          placeholder="支持 HTML 片段"
          disabled={disabled}
        />
      )
      break
    case 'number':
      control = (
        <Input
          id={inputId}
          type="number"
          value={toText(value)}
          onChange={(e) => onChange(e.target.value === '' ? undefined : Number(e.target.value))}
          disabled={disabled}
        />
      )
      break
    case 'date':
      control = (
        <Input
          id={inputId}
          type="date"
          value={toText(value).slice(0, 10)}
          onChange={(e) => onChange(e.target.value === '' ? undefined : e.target.value)}
          disabled={disabled}
        />
      )
      break
    case 'select':
      control = (
        <Select
          id={inputId}
          value={toText(value)}
          onChange={(e) => onChange(e.target.value === '' ? undefined : e.target.value)}
          disabled={disabled}
        >
          <option value="">请选择</option>
          {(field.options ?? []).map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
      )
      break
    case 'image':
      control = (
        <div className="space-y-2">
          <div className="flex gap-2">
            <Input
              id={inputId}
              value={toText(value)}
              onChange={(e) => onChange(e.target.value)}
              placeholder="图片地址"
              disabled={disabled}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled || uploading}
              onClick={() => fileRef.current?.click()}
            >
              {uploading ? '上传中…' : '上传'}
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => void handleUpload(e)}
            />
          </div>
          {toText(value) && (
            // 缩略图预览，使用原生 img 避免 next/image 域名白名单限制
            // eslint-disable-next-line @next/next/no-img-element
            <img src={toText(value)} alt={field.label} className="h-20 w-32 rounded border object-cover" />
          )}
          {error && <p className="text-xs text-destructive">{error}</p>}
        </div>
      )
      break
    case 'video':
    case 'file':
      control = (
        <Input
          id={inputId}
          value={toText(value)}
          onChange={(e) => onChange(e.target.value)}
          placeholder={field.type === 'video' ? '视频地址' : '文件地址'}
          disabled={disabled}
        />
      )
      break
    case 'relation':
      control = (
        <Input
          id={inputId}
          value={toText(value)}
          onChange={(e) => onChange(e.target.value)}
          placeholder="关联内容 ID"
          disabled={disabled}
        />
      )
      break
    default:
      control = (
        <Input
          id={inputId}
          value={toText(value)}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
        />
      )
  }

  return (
    <div className="space-y-1">
      {label}
      {control}
    </div>
  )
}
