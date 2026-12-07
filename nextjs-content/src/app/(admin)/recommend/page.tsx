import { getConfig } from '@/lib/config'
import { requirePagePermission } from '@/lib/rbac'
import { listSlotItems, listSlots } from '@/server/services/recommend.service'
import { listContents } from '@/server/services/content.service'
import {
  RecommendManager,
  type ContentOption,
  type RecommendItemView,
  type RecommendSlotView
} from '@/components/recommend/recommend-manager'

export const dynamic = 'force-dynamic'

interface RecommendPageProps {
  searchParams: Record<string, string | string[] | undefined>
}

/** 取查询参数首个值（同名参数可能为数组） */
function readParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? ''
  return value ?? ''
}

/**
 * 推荐位管理页：推荐位列表 + 选中推荐位条目 + 最近内容选项
 */
export default async function RecommendPage({ searchParams }: RecommendPageProps) {
  await requirePagePermission('recommend:manage')

  const requestedSlotId = readParam(searchParams.slotId)
  const slots = await listSlots()
  const selected = slots.find((slot) => slot.id === requestedSlotId) ?? slots[0] ?? null
  const slotItems = selected ? await listSlotItems(selected.id) : []
  const contentList = await listContents(
    { page: 1, pageSize: 100 },
    { isAdmin: true, siteIds: [], categoryIds: null }
  )
  const configSiteId = await getConfig<string>('site.defaultSiteId')

  const slotViews: RecommendSlotView[] = slots.map((slot) => ({
    id: slot.id,
    code: slot.code,
    name: slot.name,
    siteId: slot.siteId,
    itemCount: slot._count.items
  }))

  const itemViews: RecommendItemView[] = slotItems.map((item) => ({
    id: item.id,
    contentId: item.contentId,
    startAt: item.startAt ? item.startAt.toISOString() : null,
    endAt: item.endAt ? item.endAt.toISOString() : null,
    title: item.content?.title ?? '（内容已删除）',
    status: item.content?.status ?? 'UNKNOWN'
  }))

  const contentOptions: ContentOption[] = contentList.items.map((item) => ({
    id: item.id,
    title: item.title,
    status: item.status
  }))

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">推荐位管理</h1>
        <p className="text-sm text-muted-foreground">维护推荐位与推荐内容顺序，前台按生效时间与顺序输出</p>
      </div>

      <RecommendManager
        slots={slotViews}
        selectedSlotId={selected?.id ?? ''}
        items={itemViews}
        contentOptions={contentOptions}
        defaultSiteId={selected?.siteId || configSiteId || ''}
      />
    </div>
  )
}
