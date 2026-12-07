import Link from 'next/link'
import { buildDataScope, requirePagePermission } from '@/lib/rbac'
import { getDashboardStats } from '@/server/services/stats.service'
import { formatDateTime } from '@/lib/utils'
import { CONTENT_STATUS_LABELS, type ContentStatus } from '@/lib/validators/enums'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

export const dynamic = 'force-dynamic'

const statusVariant: Record<string, 'default' | 'secondary' | 'destructive' | 'success' | 'warning' | 'outline'> = {
  DRAFT: 'secondary',
  PENDING: 'warning',
  APPROVED: 'default',
  REJECTED: 'destructive',
  PUBLISHED: 'success',
  OFFLINE: 'outline',
  ARCHIVED: 'outline'
}

/** 仪表盘：核心指标 + 状态分布 + 最近更新 */
export default async function DashboardPage() {
  const user = await requirePagePermission('content:article:view')
  const scope = await buildDataScope(user.id)
  const stats = await getDashboardStats(scope)

  const cards = [
    { label: '内容总数', value: stats.total },
    { label: '待审核', value: stats.pendingCount },
    { label: '今日新建', value: stats.todayNew },
    { label: '已发布', value: stats.publishedCount }
  ]

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">仪表盘</h1>
        <p className="text-sm text-muted-foreground">欢迎回来，{user.name}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <Card key={card.label}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-normal text-muted-foreground">{card.label}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-semibold">{card.value}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle>状态分布</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {stats.statusCounts.length === 0 && <p className="text-sm text-muted-foreground">暂无内容</p>}
            {stats.statusCounts.map((item) => (
              <div key={item.status} className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">{item.label}</span>
                <span className="font-medium">{item.count}</span>
              </div>
            ))}
            <div className="pt-2">
              <Link href="/content/new" className="text-sm text-primary hover:underline">
                新建内容 →
              </Link>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>最近更新</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>标题</TableHead>
                  <TableHead>栏目</TableHead>
                  <TableHead>状态</TableHead>
                  <TableHead>更新时间</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {stats.recent.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="max-w-[260px] truncate">
                      <Link href={`/content/${item.id}/edit`} className="hover:underline">
                        {item.title}
                      </Link>
                    </TableCell>
                    <TableCell>{item.category.name}</TableCell>
                    <TableCell>
                      <Badge variant={statusVariant[item.status] ?? 'outline'}>
                        {CONTENT_STATUS_LABELS[item.status as ContentStatus] ?? item.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{formatDateTime(item.updatedAt)}</TableCell>
                  </TableRow>
                ))}
                {stats.recent.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={4} className="py-8 text-center text-muted-foreground">
                      暂无内容，去创建第一篇吧
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
