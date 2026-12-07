import Link from 'next/link'
import { buildDataScope, hasPermission, requirePagePermission } from '@/lib/rbac'
import { listCategories } from '@/server/services/category.service'
import { listContents } from '@/server/services/content.service'
import { CONTENT_STATUSES, CONTENT_STATUS_LABELS, type ContentStatus } from '@/lib/validators/enums'
import { formatDateTime } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ContentListToolbar } from '@/components/content/content-list-toolbar'
import { ContentRowActions } from '@/components/content/content-row-actions'

export const dynamic = 'force-dynamic'

type BadgeVariant = 'default' | 'secondary' | 'destructive' | 'success' | 'warning' | 'outline'

/** 内容状态 -> 徽标样式 */
const STATUS_VARIANTS: Record<ContentStatus, BadgeVariant> = {
  DRAFT: 'secondary',
  PENDING: 'warning',
  APPROVED: 'default',
  REJECTED: 'destructive',
  PUBLISHED: 'success',
  OFFLINE: 'outline',
  ARCHIVED: 'outline'
}

interface ContentListPageProps {
  searchParams: Record<string, string | string[] | undefined>
}

/** 取查询参数首个值（同名参数可能为数组） */
function readParam(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0]
  return value
}

/** 解析状态参数，非法值忽略 */
function parseStatus(value: string | undefined): ContentStatus | undefined {
  if (!value) return undefined
  return (CONTENT_STATUSES as readonly string[]).includes(value) ? (value as ContentStatus) : undefined
}

/** 构造分页链接，保留当前筛选条件 */
function buildPageHref(
  page: number,
  filters: { pageSize: number; status?: string; categoryId?: string; keyword?: string }
): string {
  const search = new URLSearchParams()
  search.set('page', String(page))
  search.set('pageSize', String(filters.pageSize))
  if (filters.status) search.set('status', filters.status)
  if (filters.categoryId) search.set('categoryId', filters.categoryId)
  if (filters.keyword) search.set('keyword', filters.keyword)
  return `/content?${search.toString()}`
}

/** 内容列表页：筛选 + 分页 + 行操作 */
export default async function ContentListPage({ searchParams }: ContentListPageProps) {
  const user = await requirePagePermission('content:article:view')
  const scope = await buildDataScope(user.id)

  const page = Math.max(1, Number(readParam(searchParams.page)) || 1)
  const pageSize = Math.min(100, Math.max(1, Number(readParam(searchParams.pageSize)) || 10))
  const status = parseStatus(readParam(searchParams.status))
  const categoryId = readParam(searchParams.categoryId)?.trim() || undefined
  const keyword = readParam(searchParams.keyword)?.trim() || undefined

  const [result, categories, canCreate, canUpdate, canDelete, canPublish] = await Promise.all([
    listContents({ page, pageSize, status, categoryId, keyword }, scope),
    listCategories(),
    hasPermission(user.id, 'content:article:create'),
    hasPermission(user.id, 'content:article:update'),
    hasPermission(user.id, 'content:article:delete'),
    hasPermission(user.id, 'content:article:publish')
  ])

  const totalPages = Math.max(1, Math.ceil(result.total / pageSize))
  const categoryOptions = categories.map((item) => ({
    id: item.id,
    name: item.name,
    modelId: item.modelId
  }))

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">内容管理</h1>
          <p className="text-sm text-muted-foreground">共 {result.total} 篇内容，按置顶、权重与更新时间排序</p>
        </div>
        {canCreate && (
          <Link href="/content/new" className={buttonVariants()}>
            新建内容
          </Link>
        )}
      </div>

      <Card>
        <CardContent className="pt-5">
          <ContentListToolbar
            categories={categoryOptions}
            status={status}
            categoryId={categoryId}
            keyword={keyword}
          />
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-5">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>标题</TableHead>
                <TableHead>栏目</TableHead>
                <TableHead>状态</TableHead>
                <TableHead>版本</TableHead>
                <TableHead>更新时间</TableHead>
                <TableHead className="text-right">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="max-w-[320px]">
                    <div className="truncate font-medium">
                      {canUpdate ? (
                        <Link href={`/content/${item.id}/edit`} className="hover:underline">
                          {item.title}
                        </Link>
                      ) : (
                        item.title
                      )}
                    </div>
                    {item.tagNames.length > 0 && (
                      <div className="mt-1 truncate text-xs text-muted-foreground">
                        {item.tagNames.join(' / ')}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{item.category.name}</TableCell>
                  <TableCell>
                    <Badge variant={STATUS_VARIANTS[item.status as ContentStatus] ?? 'outline'}>
                      {CONTENT_STATUS_LABELS[item.status as ContentStatus] ?? item.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    v{item.currentVersion}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    {formatDateTime(item.updatedAt)}
                  </TableCell>
                  <TableCell>
                    <ContentRowActions
                      id={item.id}
                      status={item.status}
                      permissions={{
                        view: true,
                        update: canUpdate,
                        delete: canDelete,
                        publish: canPublish,
                        create: canCreate
                      }}
                    />
                  </TableCell>
                </TableRow>
              ))}
              {result.items.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                    暂无符合条件的内容
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
            <span>
              第 {page} / {totalPages} 页
            </span>
            <div className="flex items-center gap-2">
              {page > 1 ? (
                <Link
                  href={buildPageHref(page - 1, { pageSize, status, categoryId, keyword })}
                  className={buttonVariants({ variant: 'outline', size: 'sm' })}
                >
                  上一页
                </Link>
              ) : (
                <span className={buttonVariants({ variant: 'outline', size: 'sm' })} aria-disabled>
                  上一页
                </span>
              )}
              {page < totalPages ? (
                <Link
                  href={buildPageHref(page + 1, { pageSize, status, categoryId, keyword })}
                  className={buttonVariants({ variant: 'outline', size: 'sm' })}
                >
                  下一页
                </Link>
              ) : (
                <span className={buttonVariants({ variant: 'outline', size: 'sm' })} aria-disabled>
                  下一页
                </span>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
