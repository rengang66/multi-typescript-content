import Link from 'next/link'
import { notFound } from 'next/navigation'
import { hasPermission, requirePagePermission } from '@/lib/rbac'
import { getContentForEdit, listVersions } from '@/server/services/content.service'
import { buttonVariants } from '@/components/ui/button'
import { VersionDiff, type VersionOption, type VersionSnapshot } from '@/components/content/version-diff'

export const dynamic = 'force-dynamic'

/** 解析版本快照 JSON，字段缺失时给出安全默认值 */
function parseSnapshot(raw: string): VersionSnapshot {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>
    return {
      title: typeof parsed.title === 'string' ? parsed.title : '',
      body: typeof parsed.body === 'string' ? parsed.body : '',
      bodyFormat: typeof parsed.bodyFormat === 'string' ? parsed.bodyFormat : 'HTML'
    }
  } catch {
    return { title: '', body: '', bodyFormat: 'HTML' }
  }
}

interface ContentVersionsPageProps {
  params: { id: string }
}

/** 版本管理页：历史版本列表 + 双版本差异对比 + 回滚 */
export default async function ContentVersionsPage({ params }: ContentVersionsPageProps) {
  const user = await requirePagePermission('content:article:view')
  const content = await getContentForEdit(params.id).catch(() => null)
  if (!content) notFound()

  const [versions, canUpdate] = await Promise.all([
    listVersions(params.id),
    hasPermission(user.id, 'content:article:update')
  ])

  const options: VersionOption[] = versions.map((item) => ({
    version: item.version,
    createdAt: item.createdAt.toISOString(),
    createdBy: item.createdBy,
    snapshot: parseSnapshot(item.snapshot)
  }))

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">版本管理</h1>
          <p className="truncate text-sm text-muted-foreground">
            {content.title} · 当前版本 v{content.currentVersion}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href={`/content/${content.id}/edit`} className={buttonVariants({ variant: 'outline' })}>
            返回编辑
          </Link>
          <Link href="/content" className={buttonVariants({ variant: 'ghost' })}>
            内容列表
          </Link>
        </div>
      </div>

      <VersionDiff
        contentId={content.id}
        currentVersion={content.currentVersion}
        current={{ title: content.title, body: content.body, bodyFormat: content.bodyFormat }}
        versions={options}
        canRollback={canUpdate}
      />
    </div>
  )
}
