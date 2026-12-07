'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { createContentAction, saveDraftAction, updateContentAction } from '@/server/actions/content'
import type { FieldDef } from '@/lib/validators/model'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { TiptapEditor } from '@/components/editor/tiptap-editor'
import { DynamicField } from './dynamic-field'

/** 上传接口返回结构 */
interface UploadResponse {
  ok?: boolean
  data?: { id: string; url: string }
  message?: string
}

/** 可选的栏目（含绑定的内容模型） */
export interface CategoryOption {
  id: string
  name: string
  modelId: string | null
  modelLabel: string | null
}

/** 内容模型及其字段定义 */
export interface ModelOption {
  id: string
  label: string
  fields: FieldDef[]
}

/** 表单值（日期统一使用 datetime-local 字符串） */
export interface ContentFormValues {
  title: string
  subtitle: string
  summary: string
  coverUrl: string
  body: string
  bodyFormat: 'HTML' | 'MARKDOWN'
  categoryId: string
  tags: string
  author: string
  source: string
  isOriginal: boolean
  keywords: string
  seoTitle: string
  seoKeywords: string
  seoDescription: string
  weight: number
  isTop: boolean
  isRecommend: boolean
  publishAt: string
  offlineAt: string
  extraFields: Record<string, unknown>
}

export interface ContentFormProps {
  mode: 'create' | 'edit'
  contentId?: string
  /** 编辑模式下的当前状态，用于判断是否允许草稿自动保存 */
  status?: string
  categories: CategoryOption[]
  models: ModelOption[]
  initial?: Partial<ContentFormValues>
}

/** 表单默认值 */
const EMPTY_VALUES: ContentFormValues = {
  title: '',
  subtitle: '',
  summary: '',
  coverUrl: '',
  body: '',
  bodyFormat: 'HTML',
  categoryId: '',
  tags: '',
  author: '',
  source: '',
  isOriginal: true,
  keywords: '',
  seoTitle: '',
  seoKeywords: '',
  seoDescription: '',
  weight: 0,
  isTop: false,
  isRecommend: false,
  publishAt: '',
  offlineAt: '',
  extraFields: {}
}

/** 合并初始值，未提供的字段回退到默认值 */
function buildInitialValues(initial?: Partial<ContentFormValues>): ContentFormValues {
  return {
    title: initial?.title ?? EMPTY_VALUES.title,
    subtitle: initial?.subtitle ?? EMPTY_VALUES.subtitle,
    summary: initial?.summary ?? EMPTY_VALUES.summary,
    coverUrl: initial?.coverUrl ?? EMPTY_VALUES.coverUrl,
    body: initial?.body ?? EMPTY_VALUES.body,
    bodyFormat: initial?.bodyFormat ?? EMPTY_VALUES.bodyFormat,
    categoryId: initial?.categoryId ?? EMPTY_VALUES.categoryId,
    tags: initial?.tags ?? EMPTY_VALUES.tags,
    author: initial?.author ?? EMPTY_VALUES.author,
    source: initial?.source ?? EMPTY_VALUES.source,
    isOriginal: initial?.isOriginal ?? EMPTY_VALUES.isOriginal,
    keywords: initial?.keywords ?? EMPTY_VALUES.keywords,
    seoTitle: initial?.seoTitle ?? EMPTY_VALUES.seoTitle,
    seoKeywords: initial?.seoKeywords ?? EMPTY_VALUES.seoKeywords,
    seoDescription: initial?.seoDescription ?? EMPTY_VALUES.seoDescription,
    weight: initial?.weight ?? EMPTY_VALUES.weight,
    isTop: initial?.isTop ?? EMPTY_VALUES.isTop,
    isRecommend: initial?.isRecommend ?? EMPTY_VALUES.isRecommend,
    publishAt: initial?.publishAt ?? '',
    offlineAt: initial?.offlineAt ?? '',
    extraFields: initial?.extraFields ? { ...initial.extraFields } : {}
  }
}

/** 逗号分隔的标签文本转数组 */
function splitTags(input: string): string[] {
  const list = input
    .split(/[,，]/)
    .map((item) => item.trim())
    .filter(Boolean)
  return [...new Set(list)].slice(0, 20)
}

/** datetime-local 值转 ISO 字符串，空值返回 undefined */
function toIsoString(value: string): string | undefined {
  if (!value) return undefined
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return undefined
  return date.toISOString()
}

/** 清除动态字段中的空值，避免可选字段校验失败 */
function cleanExtraFields(input: Record<string, unknown>): Record<string, unknown> {
  const output: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(input)) {
    if (value === '' || value === undefined || value === null) continue
    output[key] = value
  }
  return output
}

/** 新建 / 编辑内容表单：基础信息 + 正文 + 模型动态字段 + 发布设置 */
export function ContentForm({ mode, contentId, status, categories, models, initial }: ContentFormProps) {
  const router = useRouter()
  const [values, setValues] = useState<ContentFormValues>(() => buildInitialValues(initial))
  const [draftId, setDraftId] = useState<string | undefined>(contentId)
  const [draftMessage, setDraftMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [coverUploading, setCoverUploading] = useState(false)
  const [coverError, setCoverError] = useState('')

  const coverInputRef = useRef<HTMLInputElement>(null)
  const savedSnapshotRef = useRef<string>('')
  const mountedRef = useRef(false)

  const canAutoSave = mode === 'create' || status === 'DRAFT' || status === 'REJECTED'

  /** 修改单个字段 */
  function setField<K extends keyof ContentFormValues>(key: K, value: ContentFormValues[K]) {
    setValues((prev) => ({ ...prev, [key]: value }))
  }

  const selectedCategory = useMemo(
    () => categories.find((item) => item.id === values.categoryId) ?? null,
    [categories, values.categoryId]
  )

  const modelFields = useMemo<FieldDef[]>(() => {
    const modelId = selectedCategory?.modelId
    if (!modelId) return []
    return models.find((item) => item.id === modelId)?.fields ?? []
  }, [selectedCategory, models])

  /** 生成模型字段默认值（切换栏目时重置动态字段） */
  function buildDefaultExtraFields(modelId: string | null | undefined): Record<string, unknown> {
    if (!modelId) return {}
    const model = models.find((item) => item.id === modelId)
    const defaults: Record<string, unknown> = {}
    for (const field of model?.fields ?? []) {
      if (field.defaultValue !== undefined && field.defaultValue !== null) {
        defaults[field.key] = field.defaultValue
      }
    }
    return defaults
  }

  /** 切换栏目：模型变化时重置动态字段 */
  function handleCategoryChange(nextId: string) {
    setValues((prev) => {
      const prevModelId = categories.find((item) => item.id === prev.categoryId)?.modelId ?? null
      const nextModelId = categories.find((item) => item.id === nextId)?.modelId ?? null
      const keepExtra = prevModelId !== null && prevModelId === nextModelId
      return {
        ...prev,
        categoryId: nextId,
        extraFields: keepExtra ? prev.extraFields : buildDefaultExtraFields(nextModelId)
      }
    })
  }

  /** 动态字段变更 */
  function handleExtraFieldChange(key: string, next: unknown) {
    setValues((prev) => ({ ...prev, extraFields: { ...prev.extraFields, [key]: next } }))
  }

  /** 上传封面图并回填地址 */
  async function handleCoverUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setCoverUploading(true)
    setCoverError('')
    try {
      const form = new FormData()
      form.append('file', file)
      const response = await fetch('/api/upload', { method: 'POST', body: form })
      const json = (await response.json()) as UploadResponse
      const data = json.data
      if (!response.ok || !json.ok || !data) {
        setCoverError(json.message ?? '封面上传失败')
        return
      }
      setField('coverUrl', data.url)
    } catch {
      setCoverError('封面上传失败，请稍后重试')
    } finally {
      setCoverUploading(false)
    }
  }

  /** 记录挂载时的快照，用于判断是否有改动 */
  useEffect(() => {
    if (mountedRef.current) return
    mountedRef.current = true
    savedSnapshotRef.current = JSON.stringify(values)
  }, [values])

  // 始终指向最新的表单值，避免定时器因每次输入被重建
  const valuesRef = useRef(values)
  useEffect(() => {
    valuesRef.current = values
  }, [values])

  /** 草稿自动保存：每 30 秒有改动时提交一次 */
  const autoSave = useCallback(async () => {
    if (!canAutoSave) return
    const current = valuesRef.current
    const snapshot = JSON.stringify(current)
    if (snapshot === savedSnapshotRef.current) return
    if (!current.categoryId) return
    const payload: Record<string, unknown> = {
      id: draftId,
      categoryId: current.categoryId,
      body: current.body,
      bodyFormat: current.bodyFormat,
      subtitle: current.subtitle,
      summary: current.summary,
      coverUrl: current.coverUrl,
      extraFields: cleanExtraFields(current.extraFields),
      publishAt: toIsoString(current.publishAt),
      offlineAt: toIsoString(current.offlineAt)
    }
    const title = current.title.trim()
    if (title) payload.title = title
    try {
      const result = await saveDraftAction(payload)
      if (result.ok) {
        savedSnapshotRef.current = snapshot
        if (result.data.id) setDraftId(result.data.id)
        setDraftMessage(`草稿已自动保存 ${new Date().toLocaleTimeString('zh-CN', { hour12: false })}`)
      } else {
        setDraftMessage(`自动保存失败：${result.error}`)
      }
    } catch {
      setDraftMessage('自动保存失败：网络异常')
    }
  }, [canAutoSave, draftId])

  useEffect(() => {
    if (!canAutoSave) return
    const timer = window.setInterval(() => {
      void autoSave()
    }, 30_000)
    return () => window.clearInterval(timer)
  }, [autoSave, canAutoSave])

  /** 提交保存：create 调新建，edit 调更新 */
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitError('')
    const title = values.title.trim()
    if (!title) {
      setSubmitError('请填写标题')
      return
    }
    if (!values.categoryId) {
      setSubmitError('请选择栏目')
      return
    }
    if (!values.body.trim()) {
      setSubmitError('请填写正文内容')
      return
    }
    const payload = {
      title,
      subtitle: values.subtitle,
      summary: values.summary,
      coverUrl: values.coverUrl,
      body: values.body,
      bodyFormat: values.bodyFormat,
      categoryId: values.categoryId,
      tags: splitTags(values.tags),
      extraFields: cleanExtraFields(values.extraFields),
      author: values.author,
      source: values.source,
      isOriginal: values.isOriginal,
      keywords: values.keywords,
      seoTitle: values.seoTitle,
      seoKeywords: values.seoKeywords,
      seoDescription: values.seoDescription,
      weight: values.weight,
      isTop: values.isTop,
      isRecommend: values.isRecommend,
      publishAt: toIsoString(values.publishAt),
      offlineAt: toIsoString(values.offlineAt)
    }

    setSaving(true)
    try {
      const result =
        mode === 'edit' && contentId
          ? await updateContentAction({ ...payload, id: contentId })
          : await createContentAction(payload)
      if (!result.ok) {
        setSubmitError(result.error)
        return
      }
      window.alert(mode === 'edit' ? '保存成功' : '创建成功')
      if (mode === 'edit') {
        router.refresh()
      } else {
        router.push('/content')
      }
    } catch {
      setSubmitError('保存失败，请稍后重试')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {submitError && (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {submitError}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>基础信息</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1">
                <Label htmlFor="field-title">
                  标题<span className="ml-1 text-destructive">*</span>
                </Label>
                <Input
                  id="field-title"
                  value={values.title}
                  onChange={(e) => setField('title', e.target.value)}
                  placeholder="请输入内容标题"
                  maxLength={200}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="field-subtitle">副标题</Label>
                  <Input
                    id="field-subtitle"
                    value={values.subtitle}
                    onChange={(e) => setField('subtitle', e.target.value)}
                    maxLength={200}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="field-category">
                    栏目<span className="ml-1 text-destructive">*</span>
                  </Label>
                  <Select
                    id="field-category"
                    value={values.categoryId}
                    onChange={(e) => handleCategoryChange(e.target.value)}
                  >
                    <option value="">请选择栏目</option>
                    {categories.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                        {item.modelLabel ? `（${item.modelLabel}）` : ''}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="field-summary">摘要</Label>
                <Textarea
                  id="field-summary"
                  value={values.summary}
                  onChange={(e) => setField('summary', e.target.value)}
                  rows={3}
                  maxLength={500}
                  placeholder="用于列表与搜索展示的简短描述"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="field-cover">封面图</Label>
                <div className="flex gap-2">
                  <Input
                    id="field-cover"
                    value={values.coverUrl}
                    onChange={(e) => setField('coverUrl', e.target.value)}
                    placeholder="图片地址"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={coverUploading}
                    onClick={() => coverInputRef.current?.click()}
                  >
                    {coverUploading ? '上传中…' : '上传'}
                  </Button>
                  <input
                    ref={coverInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handleCoverUpload(e)}
                  />
                </div>
                {coverError && <p className="text-xs text-destructive">{coverError}</p>}
                {values.coverUrl && (
                  // 缩略图预览，使用原生 img 避免 next/image 域名白名单限制
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={values.coverUrl}
                    alt="封面预览"
                    className="h-24 w-40 rounded border object-cover"
                  />
                )}
              </div>

              <div className="space-y-1">
                <Label htmlFor="field-tags">标签</Label>
                <Input
                  id="field-tags"
                  value={values.tags}
                  onChange={(e) => setField('tags', e.target.value)}
                  placeholder="多个标签用逗号分隔，最多 20 个"
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle>正文内容</CardTitle>
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  size="sm"
                  variant={values.bodyFormat === 'HTML' ? 'secondary' : 'ghost'}
                  onClick={() => setField('bodyFormat', 'HTML')}
                >
                  富文本
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={values.bodyFormat === 'MARKDOWN' ? 'secondary' : 'ghost'}
                  onClick={() => setField('bodyFormat', 'MARKDOWN')}
                >
                  Markdown
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {values.bodyFormat === 'HTML' ? (
                <TiptapEditor value={values.body} onChange={(html) => setField('body', html)} />
              ) : (
                <Textarea
                  value={values.body}
                  onChange={(e) => setField('body', e.target.value)}
                  rows={16}
                  className="font-mono"
                  placeholder="使用 Markdown 编写正文"
                />
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>扩展字段</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {!values.categoryId && (
                <p className="text-sm text-muted-foreground">请先选择栏目，系统会加载栏目绑定的模型字段</p>
              )}
              {values.categoryId && modelFields.length === 0 && (
                <p className="text-sm text-muted-foreground">所选栏目未配置自定义字段</p>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                {modelFields.map((field) => (
                  <div key={field.key} className={field.type === 'textarea' || field.type === 'richtext' ? 'sm:col-span-2' : ''}>
                    <DynamicField
                      field={field}
                      value={values.extraFields[field.key]}
                      onChange={(next) => handleExtraFieldChange(field.key, next)}
                      disabled={saving}
                    />
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>发布设置</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1">
                <Label htmlFor="field-author">作者</Label>
                <Input
                  id="field-author"
                  value={values.author}
                  onChange={(e) => setField('author', e.target.value)}
                  maxLength={50}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="field-source">来源</Label>
                <Input
                  id="field-source"
                  value={values.source}
                  onChange={(e) => setField('source', e.target.value)}
                  maxLength={100}
                />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={values.isOriginal}
                  onChange={(e) => setField('isOriginal', e.target.checked)}
                />
                原创内容
              </label>
              <div className="space-y-1">
                <Label htmlFor="field-keywords">关键词</Label>
                <Input
                  id="field-keywords"
                  value={values.keywords}
                  onChange={(e) => setField('keywords', e.target.value)}
                  placeholder="多个关键词用逗号分隔"
                  maxLength={200}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="field-weight">权重</Label>
                  <Input
                    id="field-weight"
                    type="number"
                    value={String(values.weight)}
                    onChange={(e) => setField('weight', Number(e.target.value) || 0)}
                  />
                </div>
                <div className="space-y-2 pt-5">
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={values.isTop}
                      onChange={(e) => setField('isTop', e.target.checked)}
                    />
                    置顶
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={values.isRecommend}
                      onChange={(e) => setField('isRecommend', e.target.checked)}
                    />
                    推荐
                  </label>
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="field-publish-at">定时发布时间</Label>
                <Input
                  id="field-publish-at"
                  type="datetime-local"
                  value={values.publishAt}
                  onChange={(e) => setField('publishAt', e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="field-offline-at">自动下线时间</Label>
                <Input
                  id="field-offline-at"
                  type="datetime-local"
                  value={values.offlineAt}
                  onChange={(e) => setField('offlineAt', e.target.value)}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>SEO</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="field-seo-title">SEO 标题</Label>
                <Input
                  id="field-seo-title"
                  value={values.seoTitle}
                  onChange={(e) => setField('seoTitle', e.target.value)}
                  maxLength={200}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="field-seo-keywords">SEO 关键词</Label>
                <Input
                  id="field-seo-keywords"
                  value={values.seoKeywords}
                  onChange={(e) => setField('seoKeywords', e.target.value)}
                  maxLength={200}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="field-seo-description">SEO 描述</Label>
                <Textarea
                  id="field-seo-description"
                  value={values.seoDescription}
                  onChange={(e) => setField('seoDescription', e.target.value)}
                  rows={3}
                  maxLength={500}
                />
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={saving}>
          {saving ? '保存中…' : mode === 'create' ? '创建内容' : '保存修改'}
        </Button>
        <Link href="/content" className={buttonVariants({ variant: 'outline' })}>
          返回列表
        </Link>
        <span className="text-xs text-muted-foreground">
          {canAutoSave ? draftMessage || '编辑过程中每 30 秒自动保存草稿' : '当前状态不支持草稿自动保存'}
        </span>
      </div>
    </form>
  )
}
