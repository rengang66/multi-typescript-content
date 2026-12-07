import { requirePagePermission } from '@/lib/rbac'
import { listMedia } from '@/server/services/media.service'
import { MediaManager, type MediaItemView } from '@/components/media/media-manager'

export const dynamic = 'force-dynamic'

/** 媒体库列表每页条数 */
const PAGE_SIZE = 24

interface MediaPageProps {
  searchParams: Record<string, string | string[] | undefined>
}

/** 取查询参数首个值（同名参数可能为数组） */
function readParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? ''
  return value ?? ''
}

/**
 * 媒体库页：按页/文件夹/关键词查询后交由客户端组件展示与操作
 */
export default async function MediaPage({ searchParams }: MediaPageProps) {
  await requirePagePermission('media:manage')

  const page = Math.max(1, Number(readParam(searchParams.page)) || 1)
  const folder = readParam(searchParams.folder)
  const keyword = readParam(searchParams.keyword)

  const result = await listMedia({ page, pageSize: PAGE_SIZE, folder, keyword })

  const items: MediaItemView[] = result.items.map((item) => ({
    id: item.id,
    originalName: item.originalName,
    mimeType: item.mimeType,
    size: item.size,
    url: item.url,
    folder: item.folder,
    createdAt: item.createdAt.toISOString()
  }))

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">媒体库</h1>
        <p className="text-sm text-muted-foreground">
          共 {result.total} 个文件，被内容引用时无法删除
        </p>
      </div>

      <MediaManager
        items={items}
        total={result.total}
        page={result.page}
        pageSize={result.pageSize}
        folder={folder}
        keyword={keyword}
      />
    </div>
  )
}
