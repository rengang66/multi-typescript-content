'use client'

import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { CONTENT_STATUSES, CONTENT_STATUS_LABELS } from '@/lib/validators/enums'

export interface CategoryFilterOption {
  id: string
  name: string
  modelId: string | null
}

export interface ContentListToolbarProps {
  categories: CategoryFilterOption[]
  status?: string
  categoryId?: string
  keyword?: string
}

/** 内容列表筛选工具条：状态 / 栏目 / 关键词 */
export function ContentListToolbar({ categories, status, categoryId, keyword }: ContentListToolbarProps) {
  const router = useRouter()
  const [statusValue, setStatusValue] = useState(status ?? '')
  const [categoryValue, setCategoryValue] = useState(categoryId ?? '')
  const [keywordValue, setKeywordValue] = useState(keyword ?? '')

  /** 提交筛选：重置分页并保留有效条件 */
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const params = new URLSearchParams()
    if (statusValue) params.set('status', statusValue)
    if (categoryValue) params.set('categoryId', categoryValue)
    const trimmed = keywordValue.trim()
    if (trimmed) params.set('keyword', trimmed)
    router.push(params.toString() ? `/content?${params.toString()}` : '/content')
  }

  /** 重置筛选条件 */
  function handleReset() {
    setStatusValue('')
    setCategoryValue('')
    setKeywordValue('')
    router.push('/content')
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-wrap items-end gap-3">
      <div className="w-40 space-y-1">
        <Label htmlFor="filter-status" className="text-xs text-muted-foreground">
          状态
        </Label>
        <Select id="filter-status" value={statusValue} onChange={(e) => setStatusValue(e.target.value)}>
          <option value="">全部状态</option>
          {CONTENT_STATUSES.map((item) => (
            <option key={item} value={item}>
              {CONTENT_STATUS_LABELS[item]}
            </option>
          ))}
        </Select>
      </div>

      <div className="w-48 space-y-1">
        <Label htmlFor="filter-category" className="text-xs text-muted-foreground">
          栏目
        </Label>
        <Select id="filter-category" value={categoryValue} onChange={(e) => setCategoryValue(e.target.value)}>
          <option value="">全部栏目</option>
          {categories.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </Select>
      </div>

      <div className="w-56 space-y-1">
        <Label htmlFor="filter-keyword" className="text-xs text-muted-foreground">
          关键词
        </Label>
        <Input
          id="filter-keyword"
          value={keywordValue}
          onChange={(e) => setKeywordValue(e.target.value)}
          placeholder="标题 / 摘要 / 关键词"
        />
      </div>

      <div className="flex items-center gap-2">
        <Button type="submit" size="sm">
          查询
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={handleReset}>
          重置
        </Button>
      </div>
    </form>
  )
}
