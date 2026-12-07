import Link from 'next/link'
import { requirePagePermission } from '@/lib/rbac'
import { listComments } from '@/server/services/comment.service'
import { cn, formatDateTime } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { CommentActions } from '@/components/comment/comment-actions'

export const dynamic = 'force-dynamic'

/** 评论列表每页条数 */
const PAGE_SIZE = 10

/** 评论状态文案与徽标 */
const STATUS_LABELS: Record<string, string> = {
  PENDING: '待审核',
  APPROVED: '已通过',
  REJECTED: '已驳回'
}

const STATUS_VARIANTS: Record<string, 'warning' | 'success' | 'destructive'> = {
  PENDING: 'warning',
  APPROVED: 'success',
  REJECTED: 'destructive'
}

interface CommentPageProps {
  searchParams: Record<string, string | string[] | undefined>
}

/** 取查询参数首个值（同名参数可能为数组） */
function readParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? ''
  return value ?? ''
}

/**
 * 评论管理页：按页/状态/关键词查询评论，行内完成审核、回复与删除
 */
export default async function CommentPage({ searchParams }: CommentPageProps) {
  await requirePagePermission('comment:manage')

  const page = Math.max(1, Number(readParam(searchParams.page)) || 1)
  const keyword = readParam(searchParams.keyword)
  const statusParam = readParam(searchParams.status)
  const status =
    statusParam === 'PENDING' || statusParam === 'APPROVED' || statusParam === 'REJECTED'
      ? statusParam
      : undefined

  const result = await listComments({ page, pageSize: PAGE_SIZE, status, keyword })
  const totalPages = Math.max(1, Math.ceil(result.total / PAGE_SIZE))

  /** 构造分页链接 */
  const pageHref = (target: number) => {
    const params = new URLSearchParams()
    if (status) params.set('status', status)
    if (keyword) params.set('keyword', keyword)
    if (target > 1) params.set('page', String(target))
    return `/comment${params.toString() ? `?${params.toString()}` : ''}`
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">评论管理</h1>
        <p className="text-sm text-muted-foreground">共 {result.total} 条评论</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>评论列表</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <form method="get" action="/comment" className="flex flex-wrap items-end gap-3">
            <div className="w-40">
              <Select name="status" defaultValue={status ?? ''} aria-label="评论状态">
                <option value="">全部状态</option>
                <option value="PENDING">待审核</option>
                <option value="APPROVED">已通过</option>
                <option value="REJECTED">已驳回</option>
              </Select>
            </div>
            <div className="w-64">
              <Input name="keyword" defaultValue={keyword} placeholder="搜索内容标题/昵称/评论正文" />
            </div>
            <Button type="submit" variant="secondary">
              筛选
            </Button>
            <Link href="/comment" className="text-sm text-muted-foreground hover:underline">
              重置
            </Link>
          </form>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>所属内容</TableHead>
                <TableHead>昵称</TableHead>
                <TableHead>评论内容</TableHead>
                <TableHead>状态</TableHead>
                <TableHead>时间</TableHead>
                <TableHead className="w-[280px]">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.items.map((comment) => (
                <TableRow key={comment.id}>
                  <TableCell className="max-w-[200px] truncate">
                    <Link href={`/content/${comment.contentId}/edit`} className="hover:underline">
                      {comment.content.title}
                    </Link>
                  </TableCell>
                  <TableCell>{comment.nickname}</TableCell>
                  <TableCell className="max-w-[260px]">
                    <span className="line-clamp-2 text-sm">{comment.body}</span>
                    {comment.parentId && <span className="ml-2 text-xs text-muted-foreground">（回复）</span>}
                  </TableCell>
                  <TableCell>
                    <Badge variant={STATUS_VARIANTS[comment.status] ?? 'outline'}>
                      {STATUS_LABELS[comment.status] ?? comment.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {formatDateTime(comment.createdAt)}
                  </TableCell>
                  <TableCell>
                    <CommentActions
                      commentId={comment.id}
                      contentId={comment.contentId}
                      status={comment.status}
                    />
                  </TableCell>
                </TableRow>
              ))}
              {result.items.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                    暂无评论
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>

          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>
              第 {result.page} / {totalPages} 页
            </span>
            <div className="flex gap-2">
              <Link
                href={pageHref(page - 1)}
                className={cn(
                  buttonVariants({ variant: 'outline', size: 'sm' }),
                  page <= 1 && 'pointer-events-none opacity-50'
                )}
              >
                上一页
              </Link>
              <Link
                href={pageHref(page + 1)}
                className={cn(
                  buttonVariants({ variant: 'outline', size: 'sm' }),
                  page >= totalPages && 'pointer-events-none opacity-50'
                )}
              >
                下一页
              </Link>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
