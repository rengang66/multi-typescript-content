'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  createCategoryAction,
  deleteCategoryAction,
  moveCategoryAction,
  updateCategoryAction
} from '@/server/actions/category'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'

/** 栏目树节点（客户端视图模型） */
export interface CategoryNodeView {
  id: string
  siteId: string
  parentId: string | null
  name: string
  slug: string
  modelId: string | null
  modelLabel: string | null
  sort: number
  status: string
  seoTitle: string | null
  seoKeywords: string | null
  seoDescription: string | null
  children: CategoryNodeView[]
}

/** 栏目平铺项（父级下拉、编辑回填使用） */
export interface CategoryOption {
  id: string
  siteId: string
  parentId: string | null
  name: string
  slug: string
  modelId: string | null
  modelLabel: string | null
  sort: number
  status: string
  seoTitle: string | null
  seoKeywords: string | null
  seoDescription: string | null
}

/** 内容模型下拉项 */
export interface ModelOption {
  id: string
  name: string
  label: string
  fieldCount: number
}

export interface CategoryManagerProps {
  tree: CategoryNodeView[]
  categories: CategoryOption[]
  models: ModelOption[]
  defaultSiteId: string
}

/** 表单状态（统一用字符串保存，提交时再转换） */
interface CategoryFormState {
  id: string
  siteId: string
  parentId: string
  name: string
  slug: string
  modelId: string
  sort: string
  seoTitle: string
  seoKeywords: string
  seoDescription: string
  status: 'ACTIVE' | 'DISABLED'
}

/** 构造空表单 */
function emptyForm(siteId: string): CategoryFormState {
  return {
    id: '',
    siteId,
    parentId: '',
    name: '',
    slug: '',
    modelId: '',
    sort: '0',
    seoTitle: '',
    seoKeywords: '',
    seoDescription: '',
    status: 'ACTIVE'
  }
}

/** 栏目状态文案 */
const STATUS_LABELS: Record<string, string> = { ACTIVE: '启用', DISABLED: '停用' }

/**
 * 栏目管理：树形展示 + 新建/编辑/移动/删除
 */
export function CategoryManager({ tree, categories, models, defaultSiteId }: CategoryManagerProps) {
  const router = useRouter()
  const [form, setForm] = useState<CategoryFormState>(() => emptyForm(defaultSiteId))
  const [formOpen, setFormOpen] = useState(false)
  const [movingId, setMovingId] = useState('')
  const [moveParentId, setMoveParentId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  /** 更新单个表单字段 */
  const patch = <K extends keyof CategoryFormState>(key: K, value: CategoryFormState[K]) => {
    setForm((prev) => {
      const next: CategoryFormState = { ...prev }
      next[key] = value
      return next
    })
  }

  /** 打开新建表单（可预设父栏目与站点） */
  const openCreate = (parentId = '', siteId = '') => {
    setForm({ ...emptyForm(siteId || defaultSiteId || categories[0]?.siteId || ''), parentId })
    setFormOpen(true)
    setMovingId('')
    setError('')
    setMessage('')
  }

  /** 打开编辑表单 */
  const openEdit = (item: CategoryOption) => {
    setForm({
      id: item.id,
      siteId: item.siteId,
      parentId: item.parentId ?? '',
      name: item.name,
      slug: item.slug,
      modelId: item.modelId ?? '',
      sort: String(item.sort),
      seoTitle: item.seoTitle ?? '',
      seoKeywords: item.seoKeywords ?? '',
      seoDescription: item.seoDescription ?? '',
      status: item.status === 'DISABLED' ? 'DISABLED' : 'ACTIVE'
    })
    setFormOpen(true)
    setMovingId('')
    setError('')
    setMessage('')
  }

  /** 提交新建或更新 */
  const handleSubmit = async () => {
    if (!form.siteId) {
      setError('缺少站点信息，无法保存栏目')
      return
    }
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const payload = {
        siteId: form.siteId,
        parentId: form.parentId || undefined,
        name: form.name.trim(),
        slug: form.slug.trim(),
        modelId: form.modelId || undefined,
        sort: Number(form.sort) || 0,
        seoTitle: form.seoTitle.trim() || undefined,
        seoKeywords: form.seoKeywords.trim() || undefined,
        seoDescription: form.seoDescription.trim() || undefined,
        status: form.status
      }
      const result = form.id
        ? await updateCategoryAction({ ...payload, id: form.id })
        : await createCategoryAction(payload)
      if (!result.ok) {
        setError(result.error)
        return
      }
      setMessage(form.id ? '栏目已更新' : '栏目已创建')
      setFormOpen(false)
      setForm(emptyForm(defaultSiteId))
      router.refresh()
    } finally {
      setBusy(false)
    }
  }

  /** 提交移动（更换父级） */
  const handleMove = async (id: string) => {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const result = await moveCategoryAction({ id, parentId: moveParentId || null })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setMessage('栏目已移动')
      setMovingId('')
      setMoveParentId('')
      router.refresh()
    } finally {
      setBusy(false)
    }
  }

  /** 删除栏目 */
  const handleDelete = async (item: CategoryOption) => {
    if (!window.confirm(`确认删除栏目「${item.name}」？删除后不可恢复`)) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const result = await deleteCategoryAction({ id: item.id })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setMessage('栏目已删除')
      router.refresh()
    } finally {
      setBusy(false)
    }
  }

  /** 父级下拉选项：编辑时排除自身 */
  const parentOptions = categories.filter((item) => item.id !== form.id)

  /** 递归渲染栏目树 */
  const renderNodes = (nodes: CategoryNodeView[], depth: number) =>
    nodes.map((node) => (
      <div key={node.id} className="border-b last:border-b-0">
        <div
          className="flex flex-wrap items-center gap-3 py-2 text-sm"
          style={{ paddingLeft: `${depth * 20}px` }}
        >
          <span className="min-w-[140px] font-medium">
            {depth > 0 && <span className="mr-1 text-muted-foreground">└</span>}
            {node.name}
          </span>
          <span className="min-w-[110px] text-xs text-muted-foreground">/{node.slug}</span>
          <span className="min-w-[90px] text-xs text-muted-foreground">
            模型：{node.modelLabel ?? '未绑定'}
          </span>
          <span className="min-w-[60px] text-xs text-muted-foreground">排序：{node.sort}</span>
          <Badge variant={node.status === 'ACTIVE' ? 'success' : 'outline'}>
            {STATUS_LABELS[node.status] ?? node.status}
          </Badge>
          <div className="ml-auto flex items-center gap-1">
            <Button size="sm" variant="ghost" onClick={() => openCreate(node.id, node.siteId)} disabled={busy}>
              添加子栏目
            </Button>
            <Button size="sm" variant="ghost" onClick={() => openEdit(node)} disabled={busy}>
              编辑
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setMovingId(movingId === node.id ? '' : node.id)
                setMoveParentId(node.parentId ?? '')
                setError('')
                setMessage('')
              }}
              disabled={busy}
            >
              移动
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="text-destructive"
              onClick={() => handleDelete(node)}
              disabled={busy}
            >
              删除
            </Button>
          </div>
        </div>

        {movingId === node.id && (
          <div className="flex flex-wrap items-end gap-2 pb-3" style={{ paddingLeft: `${depth * 20}px` }}>
            <div className="w-56">
              <Label className="mb-1 block text-xs text-muted-foreground">新的父栏目</Label>
              <Select value={moveParentId} onChange={(event) => setMoveParentId(event.target.value)}>
                <option value="">顶级栏目</option>
                {categories
                  .filter((item) => item.id !== node.id)
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
              </Select>
            </div>
            <Button size="sm" onClick={() => handleMove(node.id)} disabled={busy}>
              保存移动
            </Button>
            <Button size="sm" variant="outline" onClick={() => setMovingId('')} disabled={busy}>
              取消
            </Button>
          </div>
        )}

        {node.children.length > 0 && renderNodes(node.children, depth + 1)}
      </div>
    ))

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle>{form.id ? '编辑栏目' : '新建栏目'}</CardTitle>
          {!formOpen && (
            <Button size="sm" onClick={() => openCreate()}>
              新建栏目
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {!formOpen && <p className="text-sm text-muted-foreground">点击「新建栏目」或树中的「编辑」开始配置</p>}
          {formOpen && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <Label className="mb-1 block">父栏目</Label>
                  <Select value={form.parentId} onChange={(event) => patch('parentId', event.target.value)}>
                    <option value="">顶级栏目</option>
                    {parentOptions.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label className="mb-1 block">栏目名称</Label>
                  <Input
                    value={form.name}
                    onChange={(event) => patch('name', event.target.value)}
                    placeholder="例如：新闻中心"
                    maxLength={50}
                  />
                </div>
                <div>
                  <Label className="mb-1 block">slug</Label>
                  <Input
                    value={form.slug}
                    onChange={(event) => patch('slug', event.target.value)}
                    placeholder="news"
                    maxLength={50}
                  />
                </div>
                <div>
                  <Label className="mb-1 block">内容模型</Label>
                  <Select value={form.modelId} onChange={(event) => patch('modelId', event.target.value)}>
                    <option value="">不绑定</option>
                    {models.map((model) => (
                      <option key={model.id} value={model.id}>
                        {model.label}（{model.name}，{model.fieldCount} 个字段）
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label className="mb-1 block">排序</Label>
                  <Input
                    type="number"
                    value={form.sort}
                    onChange={(event) => patch('sort', event.target.value)}
                  />
                </div>
                <div>
                  <Label className="mb-1 block">状态</Label>
                  <Select
                    value={form.status}
                    onChange={(event) => patch('status', event.target.value === 'DISABLED' ? 'DISABLED' : 'ACTIVE')}
                  >
                    <option value="ACTIVE">启用</option>
                    <option value="DISABLED">停用</option>
                  </Select>
                </div>
                <div className="sm:col-span-2">
                  <Label className="mb-1 block">SEO 标题</Label>
                  <Input
                    value={form.seoTitle}
                    onChange={(event) => patch('seoTitle', event.target.value)}
                    maxLength={200}
                  />
                </div>
                <div>
                  <Label className="mb-1 block">SEO 关键词</Label>
                  <Input
                    value={form.seoKeywords}
                    onChange={(event) => patch('seoKeywords', event.target.value)}
                    placeholder="用英文逗号分隔"
                    maxLength={200}
                  />
                </div>
                <div className="sm:col-span-2 lg:col-span-3">
                  <Label className="mb-1 block">SEO 描述</Label>
                  <Textarea
                    value={form.seoDescription}
                    onChange={(event) => patch('seoDescription', event.target.value)}
                    maxLength={500}
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button onClick={handleSubmit} disabled={busy}>
                  {form.id ? '保存修改' : '创建栏目'}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    setFormOpen(false)
                    setForm(emptyForm(defaultSiteId))
                  }}
                  disabled={busy}
                >
                  取消
                </Button>
              </div>
            </div>
          )}

          {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
          {message && <p className="mt-3 text-sm text-emerald-600">{message}</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>栏目树</CardTitle>
        </CardHeader>
        <CardContent>
          {tree.length === 0 && (
            <p className="py-8 text-center text-sm text-muted-foreground">暂无栏目，先创建第一个栏目吧</p>
          )}
          {tree.length > 0 && <div>{renderNodes(tree, 0)}</div>}
        </CardContent>
      </Card>
    </div>
  )
}
