'use client'

import { useMemo, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { FIELD_TYPES } from '@/lib/validators/enums'
import { createModelAction, deleteModelAction, updateModelAction } from '@/server/actions/category'

export interface ModelRow {
  id: string
  name: string
  label: string
  fields: string
  fieldCount: number
  contentCount: number
}

export interface ModelManagerProps {
  models: ModelRow[]
}

/** 字段定义（与 src/lib/validators/model.ts 的 FieldDef 保持一致） */
export interface ModelFieldDef {
  key: string
  label: string
  type: string
  required?: boolean
  defaultValue?: unknown
  options?: { label: string; value: string }[]
  rules?: { min?: number; max?: number; pattern?: string }
}

interface FormState {
  id: string
  name: string
  label: string
  fields: string
}

const DEFAULT_FIELDS_TEXT = `[
  {
    "key": "subtitle",
    "label": "副标题",
    "type": "text",
    "required": false,
    "rules": { "max": 100 }
  }
]`

const EMPTY_FORM: FormState = { id: '', name: '', label: '', fields: DEFAULT_FIELDS_TEXT }

/** 校验字段 JSON 文本，返回解析结果或可读错误 */
function validateFieldsText(text: string): { fields: ModelFieldDef[] | null; error: string | null } {
  if (!text.trim()) return { fields: [], error: null }
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { fields: null, error: 'JSON 格式不正确，请检查括号与逗号' }
  }
  if (!Array.isArray(parsed)) return { fields: null, error: '字段定义必须是数组' }

  const keys = new Set<string>()
  const fields: ModelFieldDef[] = []
  for (let i = 0; i < parsed.length; i += 1) {
    const item = parsed[i]
    const prefix = `第 ${i + 1} 个字段`
    if (typeof item !== 'object' || item === null || Array.isArray(item)) {
      return { fields: null, error: `${prefix}必须是对象` }
    }
    const record = item as Record<string, unknown>
    const key = record.key
    const label = record.label
    const type = record.type
    if (typeof key !== 'string' || !/^[a-zA-Z][a-zA-Z0-9_]*$/.test(key)) {
      return { fields: null, error: `${prefix} key 需以字母开头，仅含字母/数字/下划线` }
    }
    if (keys.has(key)) return { fields: null, error: `字段 key「${key}」重复` }
    keys.add(key)
    if (typeof label !== 'string' || !label.trim()) {
      return { fields: null, error: `${prefix}缺少 label` }
    }
    if (typeof type !== 'string' || !(FIELD_TYPES as readonly string[]).includes(type)) {
      return { fields: null, error: `${prefix} type 不合法，可选：${FIELD_TYPES.join(' / ')}` }
    }
    fields.push(record as unknown as ModelFieldDef)
  }
  return { fields, error: null }
}

/** 内容模型管理：列表、新建/编辑字段 JSON、删除 */
export function ModelManager({ models }: ModelManagerProps) {
  const router = useRouter()
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const parsed = useMemo(() => validateFieldsText(form.fields), [form.fields])

  /** 开始编辑某个模型 */
  function startEdit(model: ModelRow): void {
    let fieldsText = model.fields
    try {
      fieldsText = JSON.stringify(JSON.parse(model.fields), null, 2)
    } catch {
      fieldsText = model.fields
    }
    setForm({ id: model.id, name: model.name, label: model.label, fields: fieldsText })
    setMessage(null)
    setError(null)
  }

  /** 重置表单为新建模式 */
  function resetForm(): void {
    setForm(EMPTY_FORM)
    setMessage(null)
    setError(null)
  }

  /** 提交新建/更新模型 */
  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    const validation = validateFieldsText(form.fields)
    if (validation.error || !validation.fields) {
      setError(validation.error ?? '字段定义不合法')
      return
    }
    setSubmitting(true)
    setMessage(null)
    setError(null)
    try {
      const payload = {
        name: form.name.trim(),
        label: form.label.trim(),
        fields: validation.fields
      }
      if (form.id) {
        let result = await updateModelAction({ id: form.id, ...payload })
        if (!result.ok && result.code === 'CONFLICT' && result.error.includes('删除会清理存量值')) {
          if (!window.confirm(`${result.error}\n\n确认继续保存并清理存量字段值吗？`)) return
          result = await updateModelAction({ id: form.id, ...payload, confirmRemoveFields: true })
        }
        if (!result.ok) {
          setError(result.error)
          return
        }
        setMessage(`模型「${payload.label}」已更新`)
      } else {
        const result = await createModelAction(payload)
        if (!result.ok) {
          setError(result.error)
          return
        }
        setMessage(`模型「${payload.label}」已创建`)
      }
      setForm(EMPTY_FORM)
      router.refresh()
    } catch {
      setError('保存失败，请稍后重试')
    } finally {
      setSubmitting(false)
    }
  }

  /** 删除模型 */
  async function handleDelete(model: ModelRow): Promise<void> {
    if (!window.confirm(`确认删除模型「${model.label}」？模型下存在内容时无法删除。`)) return
    setMessage(null)
    setError(null)
    try {
      const result = await deleteModelAction({ id: model.id })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setMessage(`模型「${model.label}」已删除`)
      if (form.id === model.id) setForm(EMPTY_FORM)
      router.refresh()
    } catch {
      setError('删除失败，请稍后重试')
    }
  }

  return (
    <div className="space-y-6">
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

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>模型标识</TableHead>
            <TableHead>名称</TableHead>
            <TableHead>字段数</TableHead>
            <TableHead>内容数</TableHead>
            <TableHead>操作</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {models.map((model) => (
            <TableRow key={model.id}>
              <TableCell className="font-medium">{model.name}</TableCell>
              <TableCell>{model.label}</TableCell>
              <TableCell>{model.fieldCount}</TableCell>
              <TableCell>
                <Badge variant={model.contentCount > 0 ? 'warning' : 'secondary'}>{model.contentCount}</Badge>
              </TableCell>
              <TableCell>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="outline" onClick={() => startEdit(model)}>
                    编辑
                  </Button>
                  <Button size="sm" variant="destructive" onClick={() => handleDelete(model)}>
                    删除
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
          {models.length === 0 && (
            <TableRow>
              <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                暂无内容模型
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>

      <form onSubmit={handleSubmit} className="space-y-4 rounded-md border p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">{form.id ? '编辑模型' : '新建模型'}</h3>
          {form.id && (
            <Button type="button" size="sm" variant="ghost" onClick={resetForm}>
              取消编辑
            </Button>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="model-name">模型标识 *</Label>
            <Input
              id="model-name"
              value={form.name}
              onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
              placeholder="小写字母/数字/下划线，如 article"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="model-label">模型名称 *</Label>
            <Input
              id="model-label"
              value={form.label}
              onChange={(e) => setForm((prev) => ({ ...prev, label: e.target.value }))}
              placeholder="如 文章"
              required
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="model-fields">字段定义（JSON 数组）*</Label>
          <Textarea
            id="model-fields"
            value={form.fields}
            onChange={(e) => setForm((prev) => ({ ...prev, fields: e.target.value }))}
            className="min-h-[220px] font-mono text-xs"
            spellCheck={false}
          />
          <p className="text-xs text-muted-foreground">
            每个字段包含 key / label / type（{FIELD_TYPES.join('、')}）/ required / options / rules，key 以字母开头且不可重复
          </p>
          {parsed.error ? (
            <p className="text-xs text-destructive">{parsed.error}</p>
          ) : (
            <p className="text-xs text-emerald-600">
              JSON 校验通过，共 {parsed.fields?.length ?? 0} 个字段：
              {(parsed.fields ?? []).map((field) => field.key).join('、') || '（空）'}
            </p>
          )}
        </div>

        <Button type="submit" disabled={submitting || Boolean(parsed.error)}>
          {submitting ? '保存中…' : form.id ? '保存修改' : '创建模型'}
        </Button>
      </form>
    </div>
  )
}
