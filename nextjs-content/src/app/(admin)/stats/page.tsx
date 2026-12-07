import { buildDataScope, requirePagePermission } from '@/lib/rbac'
import {
  getEfficiencyStats,
  getOperationStats,
  getProductionStats,
  getQualityStats,
  getTrend
} from '@/server/services/stats.service'
import { StatsDashboard } from '@/components/stats/stats-dashboard'
import { ExportButton } from '@/components/stats/export-button'

export const dynamic = 'force-dynamic'

/** 统计看板页面：服务端按数据权限取数，客户端图表渲染 */
export default async function StatsPage() {
  const user = await requirePagePermission('stats:view')
  const scope = await buildDataScope(user.id)

  const [production, quality, efficiency, operation, trend] = await Promise.all([
    getProductionStats(scope),
    getQualityStats(),
    getEfficiencyStats(),
    getOperationStats(),
    getTrend(14)
  ])

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">统计看板</h1>
          <p className="text-sm text-muted-foreground">生产、质量、效率与运营数据总览，趋势统计最近 14 天</p>
        </div>
        <ExportButton />
      </div>

      <StatsDashboard
        production={production}
        quality={quality}
        efficiency={efficiency}
        operation={operation}
        trend={trend}
      />
    </div>
  )
}
