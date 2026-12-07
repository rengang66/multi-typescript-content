'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import {
  deleteSensitiveWordAction,
  importSensitiveWordsAction,
  toggleSensitiveWordAction
} from '@/server/actions/system'

export interface SensitiveWordRow {
  id: string
  word: string
  category: string | null
  enabled: boolean
}

export interface SensitiveWordsManagerProps {
  words: SensitiveWordRow[]
}

/** 敏感词管理：批量导入、关键词筛选、启停与删除 */
export function SensitiveWordsManager({ words }: SensitiveWordsManagerProps) {
  const router = useRouter()
  const [text, setText] = useState('')
  const [category, setCategory] = useState('')
  const [keyword, setKeyword] = useState('')
  const [importing, setImporting] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const filtered = keyword.trim()
    ? words.filter((item) => item.word.toLowerCase().includes(keyword.trim().toLowerCase()))
    : words

  /** 批量导入敏感词（换行或逗号分隔） */
  async function handleImport(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    setImporting(true)
    setMessage(null)
    setError(null)
    try {
      const result = await importSensitiveWordsAction({
        words: text,
        category: category.trim() || undefined
      })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setMessage(`已导入 ${result.data.count} 个敏感词`)
      setText('')
      router.refresh()
    } catch {
      setError('导入失败，请稍后重试')
    } finally {
      setImporting(false)
    }
  }

  /** 启用/停用敏感词 */
  async function handleToggle(row: SensitiveWordRow): Promise<void> {
    setMessage(null)
    setError(null)
    try {
      const result = await toggleSensitiveWordAction({ id: row.id, enabled: !row.enabled })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setMessage(`「${row.word}」已${row.enabled ? '停用' : '启用'}`)
      router.refresh()
    } catch {
      setError('操作失败，请稍后重试')
    }
  }

  /** 删除敏感词 */
  async function handleDelete(row: SensitiveWordRow): Promise<void> {
    if (!window.confirm(`确认删除敏感词「${row.word}」？`)) return
    setMessage(null)
    setError(null)
    try {
      const result = await deleteSensitiveWordAction({ id: row.id })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setMessage(`「${row.word}」已删除`)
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

      <form onSubmit={handleImport} className="space-y-3 rounded-md border p-4">
        <h3 className="text-sm font-semibold">批量导入</h3>
        <div className="space-y-1.5">
          <Label htmlFor="sensitive-text">敏感词 *</Label>
          <Textarea
            id="sensitive-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="每行一个，或用逗号、顿号分隔"
            className="min-h-[100px]"
            required
          />
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="sensitive-category">分类</Label>
            <Input
              id="sensitive-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="如 政治 / 广告（可留空）"
              className="w-56"
            />
          </div>
          <Button type="submit" disabled={importing}>
            {importing ? '导入中…' : '导入'}
          </Button>
        </div>
      </form>

      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold">词条列表</h3>
        <Input
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          placeholder="按关键词筛选"
          className="w-56"
        />
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>敏感词</TableHead>
            <TableHead>分类</TableHead>
            <TableHead>状态</TableHead>
            <TableHead>操作</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {filtered.map((row) => (
            <TableRow key={row.id}>
              <TableCell className="font-medium">{row.word}</TableCell>
              <TableCell className="text-muted-foreground">{row.category ?? '-'}</TableCell>
              <TableCell>
                <Badge variant={row.enabled ? 'success' : 'secondary'}>{row.enabled ? '启用' : '已停用'}</Badge>
              </TableCell>
              <TableCell>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="outline" onClick={() => handleToggle(row)}>
                    {row.enabled ? '停用' : '启用'}
                  </Button>
                  <Button size="sm" variant="destructive" onClick={() => handleDelete(row)}>
                    删除
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
          {filtered.length === 0 && (
            <TableRow>
              <TableCell colSpan={4} className="py-8 text-center text-muted-foreground">
                暂无敏感词
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  )
}
