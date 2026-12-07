import Link from 'next/link'
import { requirePagePermission } from '@/lib/rbac'
import { getAuditQueue } from '@/server/services/audit.service'
import { formatDateTime } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { AuditActions } from '@/components/audit/audit-actions'

export const dynamic = 'force-dynamic'

/** 审核步骤模式文案 */
const MODE_LABELS: Record<string, string> = {
  ANY: '或签',
  ALL: '会签'
}

/**
 * 审核工作台：渲染当前用户角色可处理的待审内容列表
 */
export default async function AuditPage() {
  const user = await requirePagePermission('content:article:audit')
  const queue = await getAuditQueue(user.id)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">审核工作台</h1>
        <p className="text-sm text-muted-foreground">
          共 {queue.length} 条待您处理的内容，按提交时间升序排列
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>待审核内容</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>标题</TableHead>
                <TableHead>栏目</TableHead>
                <TableHead>提交时间</TableHead>
                <TableHead>当前步骤</TableHead>
                <TableHead className="w-[260px]">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {queue.map((item) => (
                <TableRow key={item.content.id}>
                  <TableCell className="max-w-[280px] truncate">
                    <Link href={`/content/${item.content.id}/edit`} className="hover:underline">
                      {item.content.title}
                    </Link>
                  </TableCell>
                  <TableCell>{item.content.category.name}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {formatDateTime(item.content.submitAt)}
                  </TableCell>
                  <TableCell>
                    <span className="mr-2">第 {item.step} 步</span>
                    <Badge variant={item.mode === 'ALL' ? 'warning' : 'secondary'}>
                      {MODE_LABELS[item.mode] ?? item.mode}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <AuditActions contentId={item.content.id} />
                  </TableCell>
                </TableRow>
              ))}
              {queue.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="py-10 text-center text-muted-foreground">
                    暂无待审内容，所有审核都已处理完毕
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
