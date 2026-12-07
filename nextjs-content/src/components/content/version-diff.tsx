'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { rollbackVersionAction } from '@/server/actions/content'
import { diffLines, type DiffLine } from '@/lib/diff'
import { cn, formatDateTime } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Select } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

/** 版本快照内容 */
export interface VersionSnapshot {
  title: string
  body: string
  bodyFormat: string
}

/** 版本选项（由服务端序列化后传入） */
export interface VersionOption {
  version: number
  createdAt: string
  createdBy: string | null
  snapshot: VersionSnapshot
}

export interface VersionDiffProps {
  contentId: string
  currentVersion: number
  current: VersionSnapshot
  versions: VersionOption[]
  canRollback: boolean
}

interface DiffOption {
  key: string
  label: string
  snapshot: VersionSnapshot
}

/** 把 HTML 正文转为纯文本，便于按行对比（不渲染 HTML） */
function toPlainText(snapshot: VersionSnapshot): string {
  if (snapshot.bodyFormat === 'MARKDOWN') return snapshot.body
  return snapshot.body
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|tr|blockquote)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '- ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** 差异行默认样式 */
const LINE_STYLES: Record<DiffLine['type'], string> = {
  same: 'text-foreground',
  add: 'bg-emerald-50 text-emerald-700',
  remove: 'bg-red-50 text-red-700'
}

/** 渲染差异行 */
function DiffBlock({ lines, emptyText }: { lines: DiffLine[]; emptyText: string }) {
  if (lines.length === 0) {
    return <p className="px-2 py-4 text-sm text-muted-foreground">{emptyText}</p>
  }
  return (
    <div className="max-h-[420px] overflow-auto rounded-md border bg-muted/20 py-2 font-mono text-xs leading-5">
      {lines.map((line, index) => (
        <div
          key={`${line.type}-${index}`}
          className={cn('whitespace-pre-wrap break-all px-2', LINE_STYLES[line.type])}
        >
          <span className="mr-2 select-none text-muted-foreground">
            {line.type === 'add' ? '+' : line.type === 'remove' ? '-' : ' '}
          </span>
          {line.text === '' ? '\u00A0' : line.text}
        </div>
      ))}
    </div>
  )
}

/** 版本对比：选择两个版本查看标题/正文差异，并支持回滚 */
export function VersionDiff({ contentId, currentVersion, current, versions, canRollback }: VersionDiffProps) {
  const router = useRouter()
  const [pending, setPending] = useState<number | null>(null)

  const options = useMemo<DiffOption[]>(() => {
    const list: DiffOption[] = versions.map((item) => ({
      key: String(item.version),
      label: `v${item.version} · ${formatDateTime(item.createdAt)}`,
      snapshot: item.snapshot
    }))
    list.push({ key: 'current', label: `当前版本 · v${currentVersion}`, snapshot: current })
    return list
  }, [versions, currentVersion, current])

  const fallback = useMemo<DiffOption>(
    () => ({ key: 'current', label: `当前版本 · v${currentVersion}`, snapshot: current }),
    [currentVersion, current]
  )

  const [leftKey, setLeftKey] = useState<string>(() => {
    const oldest = versions[versions.length - 1]
    return oldest ? String(oldest.version) : 'current'
  })
  const [rightKey, setRightKey] = useState<string>('current')

  const left = options.find((item) => item.key === leftKey) ?? fallback
  const right = options.find((item) => item.key === rightKey) ?? fallback

  const titleDiff = useMemo(() => diffLines(left.snapshot.title, right.snapshot.title), [left, right])
  const bodyDiff = useMemo(
    () => diffLines(toPlainText(left.snapshot), toPlainText(right.snapshot)),
    [left, right]
  )

  /** 回滚到指定版本 */
  async function handleRollback(version: number) {
    if (!window.confirm(`确认回滚到版本 v${version}？当前内容将被该版本覆盖。`)) return
    setPending(version)
    try {
      const result = await rollbackVersionAction({ contentId, version })
      if (!result.ok) {
        window.alert(result.error)
        return
      }
      window.alert('回滚成功')
      router.refresh()
    } catch {
      window.alert('回滚失败，请稍后重试')
    } finally {
      setPending(null)
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>版本对比</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-64 space-y-1">
              <span className="text-xs text-muted-foreground">对比基准（旧）</span>
              <Select value={leftKey} onChange={(e) => setLeftKey(e.target.value)}>
                {options.map((item) => (
                  <option key={`left-${item.key}`} value={item.key}>
                    {item.label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="w-64 space-y-1">
              <span className="text-xs text-muted-foreground">对比目标（新）</span>
              <Select value={rightKey} onChange={(e) => setRightKey(e.target.value)}>
                {options.map((item) => (
                  <option key={`right-${item.key}`} value={item.key}>
                    {item.label}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-sm font-medium">标题差异</div>
            <DiffBlock lines={titleDiff} emptyText="标题无差异" />
          </div>

          <div className="space-y-2">
            <div className="text-sm font-medium">正文差异（纯文本按行对比）</div>
            <DiffBlock lines={bodyDiff} emptyText="正文无差异" />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>版本列表</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>版本</TableHead>
                <TableHead>创建时间</TableHead>
                <TableHead>创建人</TableHead>
                <TableHead className="text-right">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {versions.map((item) => (
                <TableRow key={item.version}>
                  <TableCell>
                    v{item.version}
                    {item.version === currentVersion && (
                      <span className="ml-2 text-xs text-muted-foreground">当前</span>
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground">{formatDateTime(item.createdAt)}</TableCell>
                  <TableCell className="text-muted-foreground">{item.createdBy ?? '-'}</TableCell>
                  <TableCell className="text-right">
                    {canRollback && item.version !== currentVersion && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={pending !== null}
                        onClick={() => void handleRollback(item.version)}
                      >
                        回滚到此版本
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {versions.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4} className="py-8 text-center text-muted-foreground">
                    暂无历史版本
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}
