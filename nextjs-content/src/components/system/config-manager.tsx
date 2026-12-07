'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { saveConfigAction } from '@/server/actions/system'

export interface ConfigManagerProps {
  configs: Record<string, unknown>
}

/** 把配置值转成输入框可编辑的文本 */
function toDraftText(value: unknown): string {
  if (Array.isArray(value)) return value.map((item) => String(item)).join(', ')
  if (value === null || value === undefined) return ''
  return String(value)
}

/** 根据原始值的类型把输入文本还原为配置值 */
function parseDraftValue(original: unknown, text: string): unknown {
  if (typeof original === 'boolean') return text === 'true'
  if (typeof original === 'number') return Number(text)
  if (Array.isArray(original)) {
    return text
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
  }
  return text
}

/** 配置值类型文案 */
function typeLabel(value: unknown): string {
  if (typeof value === 'boolean') return '布尔'
  if (typeof value === 'number') return '数字'
  if (Array.isArray(value)) return '数组'
  return '文本'
}

/** 系统配置管理：按 key 渲染对应类型的控件并整体保存 */
export function ConfigManager({ configs }: ConfigManagerProps) {
  const router = useRouter()
  const keys = Object.keys(configs).sort()
  const [draft, setDraft] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {}
    for (const key of Object.keys(configs)) initial[key] = toDraftText(configs[key])
    return initial
  })
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  /** 更新单个配置项的编辑文本 */
  function updateDraft(key: string, value: string): void {
    setDraft((prev) => ({ ...prev, [key]: value }))
    setMessage(null)
    setError(null)
  }

  /** 保存全部配置项 */
  async function handleSave(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    setMessage(null)
    setError(null)

    const values: Record<string, unknown> = {}
    for (const key of keys) {
      const original = configs[key]
      const text = draft[key] ?? ''
      if (typeof original === 'number' && (text.trim() === '' || Number.isNaN(Number(text)))) {
        setError(`配置项「${key}」需要填写数字`)
        return
      }
      values[key] = parseDraftValue(original, text)
    }

    setSaving(true)
    try {
      const result = await saveConfigAction({ values })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setMessage('已热刷新')
      router.refresh()
    } catch {
      setError('保存失败，请稍后重试')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSave} className="space-y-4">
      {(message || error) && (
        <div
          className={
            error
              ? 'rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive'
              : 'rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700'
          }
        >
          {error ?? message}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {keys.map((key) => {
          const original = configs[key]
          const value = draft[key] ?? ''
          return (
            <div key={key} className="space-y-1.5">
              <Label htmlFor={`config-${key}`}>
                {key}
                <span className="ml-2 text-xs font-normal text-muted-foreground">{typeLabel(original)}</span>
              </Label>

              {typeof original === 'boolean' ? (
                <Select
                  id={`config-${key}`}
                  value={value === 'true' ? 'true' : 'false'}
                  onChange={(e) => updateDraft(key, e.target.value)}
                >
                  <option value="true">开启</option>
                  <option value="false">关闭</option>
                </Select>
              ) : typeof original === 'number' ? (
                <Input
                  id={`config-${key}`}
                  type="number"
                  value={value}
                  onChange={(e) => updateDraft(key, e.target.value)}
                />
              ) : (
                <Input
                  id={`config-${key}`}
                  value={value}
                  onChange={(e) => updateDraft(key, e.target.value)}
                  placeholder={Array.isArray(original) ? '多个值用英文逗号分隔' : ''}
                />
              )}
            </div>
          )
        })}
      </div>

      <Button type="submit" disabled={saving}>
        {saving ? '保存中…' : '保存配置'}
      </Button>
    </form>
  )
}
