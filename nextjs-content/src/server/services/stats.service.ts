import ExcelJS from 'exceljs'
import { prisma } from '@/lib/db'
import { dataScopeToContentWhere, type DataScope } from '@/lib/rbac'
import { dateKey, formatDate } from '@/lib/utils'
import { CONTENT_STATUS_LABELS, type ContentStatus } from '@/lib/validators/enums'

export interface TrendPoint {
  date: string
  created: number
  published: number
  pv: number
  uv: number
}

/** 首页仪表盘数据 */
export async function getDashboardStats(scope: DataScope) {
  const where = { deletedAt: null, ...dataScopeToContentWhere(scope) }
  const startOfDay = new Date()
  startOfDay.setHours(0, 0, 0, 0)

  const [statusRows, pendingCount, todayNew, publishedCount, recent, unread] = await Promise.all([
    prisma.content.groupBy({ by: ['status'], where, _count: { _all: true } }),
    prisma.content.count({ where: { ...where, status: 'PENDING' } }),
    prisma.content.count({ where: { ...where, createdAt: { gte: startOfDay } } }),
    prisma.content.count({ where: { ...where, status: 'PUBLISHED' } }),
    prisma.content.findMany({
      where,
      include: { category: { select: { name: true } } },
      orderBy: { updatedAt: 'desc' },
      take: 8
    }),
    prisma.content.count({ where })
  ])

  return {
    total: unread,
    pendingCount,
    todayNew,
    publishedCount,
    statusCounts: statusRows.map((r) => ({
      status: r.status,
      label: CONTENT_STATUS_LABELS[r.status as ContentStatus] ?? r.status,
      count: r._count._all
    })),
    recent
  }
}

/** 生产统计：状态分布 / 栏目分布 / 编辑人产出 */
export async function getProductionStats(scope: DataScope) {
  const where = { deletedAt: null, ...dataScopeToContentWhere(scope) }
  const [byStatus, byCategory, byEditor] = await Promise.all([
    prisma.content.groupBy({ by: ['status'], where, _count: { _all: true } }),
    prisma.content.groupBy({ by: ['categoryId'], where, _count: { _all: true } }),
    prisma.content.groupBy({ by: ['createdBy'], where, _count: { _all: true } })
  ])

  const categoryIds = byCategory.map((r) => r.categoryId)
  const categories = await prisma.category.findMany({
    where: { id: { in: categoryIds } },
    select: { id: true, name: true }
  })
  const categoryMap = new Map(categories.map((c) => [c.id, c.name]))

  const userIds = byEditor.map((r) => r.createdBy)
  const users = await prisma.user.findMany({
    where: { id: { in: userIds } },
    select: { id: true, username: true, realName: true }
  })
  const userMap = new Map(users.map((u) => [u.id, u.realName || u.username]))

  return {
    byStatus: byStatus.map((r) => ({
      status: r.status,
      label: CONTENT_STATUS_LABELS[r.status as ContentStatus] ?? r.status,
      count: r._count._all
    })),
    byCategory: byCategory.map((r) => ({
      categoryId: r.categoryId,
      name: categoryMap.get(r.categoryId) ?? '未知栏目',
      count: r._count._all
    })),
    byEditor: byEditor.map((r) => ({
      userId: r.createdBy,
      name: userMap.get(r.createdBy) ?? '未知用户',
      count: r._count._all
    }))
  }
}

/** 质量统计：审核通过率 / 驳回率 / 敏感词命中提交数 */
export async function getQualityStats() {
  const [auditRows, sensitiveHits] = await Promise.all([
    prisma.auditRecord.groupBy({ by: ['result'], _count: { _all: true } }),
    prisma.operationLog.count({
      where: { action: 'content.submitAudit', detail: { contains: '"sensitiveHits":["' } }
    })
  ])
  const pass = auditRows.find((r) => r.result === 'PASS')?._count._all ?? 0
  const reject = auditRows.find((r) => r.result === 'REJECT')?._count._all ?? 0
  const total = pass + reject
  return {
    pass,
    reject,
    total,
    passRate: total > 0 ? Number(((pass / total) * 100).toFixed(2)) : 0,
    rejectRate: total > 0 ? Number(((reject / total) * 100).toFixed(2)) : 0,
    sensitiveHits
  }
}

/** 效率统计：平均审核时长（submitAt → auditAt） */
export async function getEfficiencyStats() {
  const contents = await prisma.content.findMany({
    where: {
      deletedAt: null,
      submitAt: { not: null },
      auditAt: { not: null }
    },
    select: { submitAt: true, auditAt: true, categoryId: true }
  })
  if (contents.length === 0) return { averageHours: 0, samples: 0 }
  const totalHours = contents.reduce((sum, c) => {
    if (!c.submitAt || !c.auditAt) return sum
    return sum + (c.auditAt.getTime() - c.submitAt.getTime()) / (60 * 60 * 1000)
  }, 0)
  return {
    averageHours: Number((totalHours / contents.length).toFixed(2)),
    samples: contents.length
  }
}

/** 运营统计：PV/UV/点赞/分享 + 评论量 */
export async function getOperationStats() {
  const [metricSum, commentCount, topContents] = await Promise.all([
    prisma.contentMetric.aggregate({
      _sum: { pv: true, uv: true, likes: true, shares: true }
    }),
    prisma.comment.count({ where: { deletedAt: null, status: 'APPROVED' } }),
    prisma.contentMetric.groupBy({
      by: ['contentId'],
      _sum: { pv: true },
      orderBy: { _sum: { pv: 'desc' } },
      take: 10
    })
  ])

  const contents = await prisma.content.findMany({
    where: { id: { in: topContents.map((t) => t.contentId) } },
    select: { id: true, title: true }
  })
  const titleMap = new Map(contents.map((c) => [c.id, c.title]))

  return {
    pv: metricSum._sum.pv ?? 0,
    uv: metricSum._sum.uv ?? 0,
    likes: metricSum._sum.likes ?? 0,
    shares: metricSum._sum.shares ?? 0,
    comments: commentCount,
    topContents: topContents.map((t) => ({
      contentId: t.contentId,
      title: titleMap.get(t.contentId) ?? '未知内容',
      pv: t._sum.pv ?? 0
    }))
  }
}

/** 趋势统计：最近 N 天的创建/发布量与 PV/UV（JS 聚合，避免 SQLite 日期函数差异） */
export async function getTrend(days = 14): Promise<TrendPoint[]> {
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  start.setDate(start.getDate() - days + 1)

  const [contents, metrics] = await Promise.all([
    prisma.content.findMany({
      where: {
        OR: [{ createdAt: { gte: start } }, { publishedAt: { gte: start } }]
      },
      select: { createdAt: true, publishedAt: true }
    }),
    prisma.contentMetric.findMany({ where: { date: { gte: dateKey(start) } } })
  ])

  const points = new Map<string, TrendPoint>()
  for (let i = 0; i < days; i += 1) {
    const d = new Date(start)
    d.setDate(start.getDate() + i)
    const key = formatDate(d)
    points.set(key, { date: key, created: 0, published: 0, pv: 0, uv: 0 })
  }

  for (const content of contents) {
    const createdKey = formatDate(content.createdAt)
    const createdPoint = points.get(createdKey)
    if (createdPoint) createdPoint.created += 1
    if (content.publishedAt) {
      const publishedPoint = points.get(formatDate(content.publishedAt))
      if (publishedPoint) publishedPoint.published += 1
    }
  }
  for (const metric of metrics) {
    const point = points.get(metric.date)
    if (point) {
      point.pv += metric.pv
      point.uv += metric.uv
    }
  }
  return [...points.values()]
}

/** 导出统计 Excel（返回 base64，前端生成下载） */
export async function exportStatsExcel(scope: DataScope): Promise<{ filename: string; base64: string }> {
  const [production, quality, efficiency, operation, trend] = await Promise.all([
    getProductionStats(scope),
    getQualityStats(),
    getEfficiencyStats(),
    getOperationStats(),
    getTrend(30)
  ])

  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'nextjs-content'

  const statusSheet = workbook.addWorksheet('生产统计')
  statusSheet.columns = [
    { header: '状态', key: 'label', width: 20 },
    { header: '数量', key: 'count', width: 12 }
  ]
  production.byStatus.forEach((row) => statusSheet.addRow(row))

  const categorySheet = workbook.addWorksheet('栏目分布')
  categorySheet.columns = [
    { header: '栏目', key: 'name', width: 24 },
    { header: '数量', key: 'count', width: 12 }
  ]
  production.byCategory.forEach((row) => categorySheet.addRow(row))

  const qualitySheet = workbook.addWorksheet('质量统计')
  qualitySheet.columns = [
    { header: '指标', key: 'name', width: 24 },
    { header: '数值', key: 'value', width: 16 }
  ]
  qualitySheet.addRow({ name: '审核通过', value: quality.pass })
  qualitySheet.addRow({ name: '审核驳回', value: quality.reject })
  qualitySheet.addRow({ name: '通过率(%)', value: quality.passRate })
  qualitySheet.addRow({ name: '平均审核时长(小时)', value: efficiency.averageHours })

  const operationSheet = workbook.addWorksheet('运营统计')
  operationSheet.columns = [
    { header: '指标', key: 'name', width: 24 },
    { header: '数值', key: 'value', width: 16 }
  ]
  operationSheet.addRow({ name: 'PV', value: operation.pv })
  operationSheet.addRow({ name: 'UV', value: operation.uv })
  operationSheet.addRow({ name: '点赞', value: operation.likes })
  operationSheet.addRow({ name: '分享', value: operation.shares })
  operationSheet.addRow({ name: '有效评论', value: operation.comments })

  const trendSheet = workbook.addWorksheet('趋势')
  trendSheet.columns = [
    { header: '日期', key: 'date', width: 14 },
    { header: '新建', key: 'created', width: 10 },
    { header: '发布', key: 'published', width: 10 },
    { header: 'PV', key: 'pv', width: 10 },
    { header: 'UV', key: 'uv', width: 10 }
  ]
  trend.forEach((row) => trendSheet.addRow(row))

  const buffer = await workbook.xlsx.writeBuffer()
  return {
    filename: `stats-${dateKey()}.xlsx`,
    base64: Buffer.from(buffer).toString('base64')
  }
}
