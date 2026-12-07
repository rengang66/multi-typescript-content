import Link from 'next/link'
import { requirePagePermission } from '@/lib/rbac'
import { listLogs } from '@/server/services/log.service'
import { safeJsonParse } from '@/lib/json'
import { formatDateTime, parsePagination } from '@/lib/utils'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

export const dynamic = 'force-dynamic'

interface LogsPageProps {
  searchParams: Record<string, string | string[] | undefined>
}

/** 读取单个查询参数（数组取第一个） */
function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

interface LogRow {
  id: string
  createdAt: string
  username: string
  action: string
  targetType: string
  targetId: string
  detail: string | null
}

/** 详情值转字符串（对象/数组走 JSON） */
function formatDetailValue(value: unknown): string {
  if (value === null || value === undefined) return '-'
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  try {
    return JSON.stringify(value)
  } catch {
    return '-'
  }
}

/** 把 detail JSON 折叠成一行摘要 */
function summarizeDetail(raw: string | null): string {
  if (!raw) return '-'
  const parsed = safeJsonParse<{ after?: unknown }>(raw, {})
  const after = parsed.after
  if (after && typeof after === 'object' && !Array.isArray(after)) {
    const text = Object.entries(after as Record<string, unknown>)
      .map(([key, value]) => `${key}=${formatDetailValue(value)}`)
      .join('，')
    if (text) return text.length > 120 ? `${text.slice(0, 120)}…` : text
  }
  return raw.length > 120 ? `${raw.slice(0, 120)}…` : raw
}

/** 操作日志页面：筛选 + 分页表格 */
export default async function LogsPage({ searchParams }: LogsPageProps) {
  await requirePagePermission('system:log:view')

  const { page, pageSize } = parsePagination({
    page: firstParam(searchParams.page),
    pageSize: firstParam(searchParams.pageSize)
  })
  const action = firstParam(searchParams.action)?.trim() || undefined
  const targetType = firstParam(searchParams.targetType)?.trim() || undefined
  const username = firstParam(searchParams.username)?.trim() || undefined

  const result = await listLogs({ page, pageSize, action, targetType, username })
  const rows: LogRow[] = result.items.map((log) => ({
    id: log.id,
    createdAt: formatDateTime(log.createdAt),
    username: log.username ?? '-',
    action: log.action,
    targetType: log.targetType,
    targetId: log.targetId ?? '-',
    detail: log.detail
  }))

  const totalPages = Math.max(1, Math.ceil(result.total / pageSize))
  const buildHref = (targetPage: number): string => {
    const params = new URLSearchParams()
    if (action) params.set('action', action)
    if (targetType) params.set('targetType', targetType)
    if (username) params.set('username', username)
    params.set('page', String(targetPage))
    params.set('pageSize', String(pageSize))
    return `/system/logs?${params.toString()}`
  }

  const inputClass =
    'h-9 rounded-md border border-input bg-transparent px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring'

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">操作日志</h1>
        <p className="text-sm text-muted-foreground">记录全部写操作，共 {result.total} 条</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>筛选条件</CardTitle>
        </CardHeader>
        <CardContent>
          <form action="/system/logs" method="get" className="flex flex-wrap items-end gap-3">
            <input
              type="text"
              name="action"
              defaultValue={action ?? ''}
              placeholder="动作，如 content.submitAudit"
              className={`${inputClass} w-64`}
            />
            <input
              type="text"
              name="targetType"
              defaultValue={targetType ?? ''}
              placeholder="对象类型，如 Content"
              className={`${inputClass} w-44`}
            />
            <input
              type="text"
              name="username"
              defaultValue={username ?? ''}
              placeholder="操作人"
              className={`${inputClass} w-40`}
            />
            <input type="hidden" name="pageSize" value={String(pageSize)} />
            <button
              type="submit"
              className="h-9 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              查询
            </button>
            <Link href="/system/logs" className="h-9 rounded-md border px-4 text-sm leading-9 hover:bg-muted">
              重置
            </Link>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>日志列表</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>时间</TableHead>
                <TableHead>操作人</TableHead>
                <TableHead>动作</TableHead>
                <TableHead>对象</TableHead>
                <TableHead>详情</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((log) => (
                <TableRow key={log.id}>
                  <TableCell className="whitespace-nowrap text-muted-foreground">{log.createdAt}</TableCell>
                  <TableCell>{log.username}</TableCell>
                  <TableCell className="font-medium">{log.action}</TableCell>
                  <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                    {log.targetType}
                    {log.targetId !== '-' && <span className="ml-1">#{log.targetId}</span>}
                  </TableCell>
                  <TableCell
                    className="max-w-[380px] truncate text-xs text-muted-foreground"
                    title={log.detail ?? '-'}
                  >
                    {summarizeDetail(log.detail)}
                  </TableCell>
                </TableRow>
              ))}
              {rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                    暂无日志
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>

          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>
              第 {page} / {totalPages} 页
            </span>
            <div className="flex items-center gap-2">
              {page > 1 ? (
                <Link href={buildHref(page - 1)} className="rounded-md border px-3 py-1 hover:bg-muted">
                  上一页
                </Link>
              ) : (
                <span className="cursor-not-allowed rounded-md border px-3 py-1 opacity-50">上一页</span>
              )}
              {page < totalPages ? (
                <Link href={buildHref(page + 1)} className="rounded-md border px-3 py-1 hover:bg-muted">
                  下一页
                </Link>
              ) : (
                <span className="cursor-not-allowed rounded-md border px-3 py-1 opacity-50">下一页</span>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
