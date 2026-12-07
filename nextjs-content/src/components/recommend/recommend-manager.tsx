'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  addRecommendItemsAction,
  removeRecommendItemAction,
  saveSlotAction,
  sortRecommendItemsAction
} from '@/server/actions/recommend'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { CONTENT_STATUS_LABELS, type ContentStatus } from '@/lib/validators/enums'
import { cn, formatDateTime } from '@/lib/utils'

/** 推荐位视图模型 */
export interface RecommendSlotView {
  id: string
  code: string
  name: string
  siteId: string
  itemCount: number
}

/** 推荐条目视图模型 */
export interface RecommendItemView {
  id: string
  contentId: string
  startAt: string | null
  endAt: string | null
  title: string
  status: string
}

/** 可添加内容选项 */
export interface ContentOption {
  id: string
  title: string
  status: string
}

export interface RecommendManagerProps {
  slots: RecommendSlotView[]
  selectedSlotId: string
  items: RecommendItemView[]
  contentOptions: ContentOption[]
  defaultSiteId: string
}

/**
 * 推荐位管理：切换推荐位、新建推荐位、添加内容、调整顺序与移除条目
 */
export function RecommendManager({
  slots,
  selectedSlotId,
  items,
  contentOptions,
  defaultSiteId
}: RecommendManagerProps) {
  const router = useRouter()
  const [orderedItems, setOrderedItems] = useState<RecommendItemView[]>(items)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [search, setSearch] = useState('')
  const [slotForm, setSlotForm] = useState({ code: '', name: '', siteId: defaultSiteId })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  // 服务端刷新后同步本地顺序
  useEffect(() => {
    setOrderedItems(items)
  }, [items])

  /** 提交新建推荐位 */
  const handleCreateSlot = async () => {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const result = await saveSlotAction({
        code: slotForm.code.trim(),
        name: slotForm.name.trim(),
        siteId: slotForm.siteId.trim()
      })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setMessage('推荐位已创建')
      setSlotForm({ code: '', name: '', siteId: defaultSiteId })
      router.push(`/recommend?slotId=${result.data.id}`)
      router.refresh()
    } finally {
      setBusy(false)
    }
  }

  /** 勾选/取消勾选待添加内容 */
  const toggleContent = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]))
  }

  /** 添加选中内容到当前推荐位 */
  const handleAddItems = async () => {
    if (!selectedSlotId) {
      setError('请先选择或新建推荐位')
      return
    }
    if (selectedIds.length === 0) {
      setError('请先勾选要添加的内容')
      return
    }
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const result = await addRecommendItemsAction({ slotId: selectedSlotId, contentIds: selectedIds })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setMessage(result.data.count > 0 ? `已添加 ${result.data.count} 条内容` : '所选项均已在推荐位中')
      setSelectedIds([])
      router.refresh()
    } finally {
      setBusy(false)
    }
  }

  /** 保存条目顺序 */
  const saveOrder = async (next: RecommendItemView[]) => {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const result = await sortRecommendItemsAction({
        slotId: selectedSlotId,
        itemIds: next.map((item) => item.id)
      })
      if (!result.ok) {
        setError(result.error)
        setOrderedItems(items)
        return
      }
      setMessage('排序已保存')
      router.refresh()
    } finally {
      setBusy(false)
    }
  }

  /** 上移/下移条目 */
  const moveItem = (index: number, offset: -1 | 1) => {
    const target = index + offset
    if (target < 0 || target >= orderedItems.length) return
    const next = [...orderedItems]
    const [removed] = next.splice(index, 1)
    next.splice(target, 0, removed)
    setOrderedItems(next)
    void saveOrder(next)
  }

  /** 移除推荐条目 */
  const handleRemove = async (item: RecommendItemView) => {
    if (!window.confirm(`确认将「${item.title}」移出推荐位？`)) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const result = await removeRecommendItemAction({ itemId: item.id })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setMessage('已移出推荐位')
      router.refresh()
    } finally {
      setBusy(false)
    }
  }

  const filteredOptions = contentOptions.filter((option) =>
    search.trim() ? option.title.toLowerCase().includes(search.trim().toLowerCase()) : true
  )

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>推荐位</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {slots.map((slot) => (
              <Link
                key={slot.id}
                href={`/recommend?slotId=${slot.id}`}
                className={cn(
                  'rounded-md border px-3 py-2 text-sm transition-colors',
                  slot.id === selectedSlotId
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'hover:bg-muted'
                )}
              >
                {slot.name}
                <span className="ml-2 text-xs opacity-80">
                  {slot.code} · {slot.itemCount} 条
                </span>
              </Link>
            ))}
            {slots.length === 0 && <p className="text-sm text-muted-foreground">暂无推荐位，请在下方新建</p>}
          </div>

          <div className="flex flex-wrap items-end gap-3 border-t pt-4">
            <div className="w-40">
              <Label className="mb-1 block text-xs text-muted-foreground">编码</Label>
              <Input
                value={slotForm.code}
                onChange={(event) => setSlotForm((prev) => ({ ...prev, code: event.target.value }))}
                placeholder="home-top"
                maxLength={50}
              />
            </div>
            <div className="w-48">
              <Label className="mb-1 block text-xs text-muted-foreground">名称</Label>
              <Input
                value={slotForm.name}
                onChange={(event) => setSlotForm((prev) => ({ ...prev, name: event.target.value }))}
                placeholder="首页头条"
                maxLength={50}
              />
            </div>
            <div className="w-56">
              <Label className="mb-1 block text-xs text-muted-foreground">站点 ID</Label>
              <Input
                value={slotForm.siteId}
                onChange={(event) => setSlotForm((prev) => ({ ...prev, siteId: event.target.value }))}
                placeholder="站点 ID"
              />
            </div>
            <Button onClick={handleCreateSlot} disabled={busy}>
              新建推荐位
            </Button>
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}
          {message && <p className="text-sm text-emerald-600">{message}</p>}
        </CardContent>
      </Card>

      {!selectedSlotId && (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            请先选择或新建一个推荐位
          </CardContent>
        </Card>
      )}

      {selectedSlotId && (
        <>
          <Card>
            <CardHeader>
              <CardTitle>添加内容（已选 {selectedIds.length} 条）</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="w-64">
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="按标题过滤"
                />
              </div>
              <div className="max-h-64 space-y-1 overflow-y-auto rounded-md border p-2">
                {filteredOptions.map((option) => (
                  <label key={option.id} className="flex items-center gap-2 py-1 text-sm">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(option.id)}
                      onChange={() => toggleContent(option.id)}
                      disabled={busy}
                    />
                    <span className="truncate">{option.title}</span>
                    <Badge variant="outline" className="ml-auto shrink-0">
                      {CONTENT_STATUS_LABELS[option.status as ContentStatus] ?? option.status}
                    </Badge>
                  </label>
                ))}
                {filteredOptions.length === 0 && (
                  <p className="py-4 text-center text-sm text-muted-foreground">没有匹配的内容</p>
                )}
              </div>
              <Button onClick={handleAddItems} disabled={busy || selectedIds.length === 0}>
                添加到推荐位
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>推荐条目（{orderedItems.length} 条）</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="divide-y">
                {orderedItems.map((item, index) => (
                  <div key={item.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                    <span className="w-8 text-muted-foreground">{index + 1}</span>
                    <span className="min-w-[200px] flex-1 truncate font-medium">{item.title}</span>
                    <Badge variant={item.status === 'PUBLISHED' ? 'success' : 'outline'}>
                      {CONTENT_STATUS_LABELS[item.status as ContentStatus] ?? item.status}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      生效：{item.startAt ? formatDateTime(item.startAt) : '立即'} ~{' '}
                      {item.endAt ? formatDateTime(item.endAt) : '长期'}
                    </span>
                    <div className="flex items-center gap-1">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => moveItem(index, -1)}
                        disabled={busy || index === 0}
                      >
                        上移
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => moveItem(index, 1)}
                        disabled={busy || index === orderedItems.length - 1}
                      >
                        下移
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive"
                        onClick={() => handleRemove(item)}
                        disabled={busy}
                      >
                        移除
                      </Button>
                    </div>
                  </div>
                ))}
                {orderedItems.length === 0 && (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    该推荐位还没有内容，先在上方勾选添加
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}
