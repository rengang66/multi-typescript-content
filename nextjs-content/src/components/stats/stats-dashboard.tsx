'use client'

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export interface StatusCountRow {
  status: string
  label: string
  count: number
}

export interface CategoryCountRow {
  categoryId: string
  name: string
  count: number
}

export interface EditorCountRow {
  userId: string
  name: string
  count: number
}

export interface TrendRow {
  date: string
  created: number
  published: number
  pv: number
  uv: number
}

export interface QualityRow {
  pass: number
  reject: number
  total: number
  passRate: number
  rejectRate: number
  sensitiveHits: number
}

export interface EfficiencyRow {
  averageHours: number
  samples: number
}

export interface TopContentRow {
  contentId: string
  title: string
  pv: number
}

export interface OperationRow {
  pv: number
  uv: number
  likes: number
  shares: number
  comments: number
  topContents: TopContentRow[]
}

export interface StatsDashboardProps {
  production: {
    byStatus: StatusCountRow[]
    byCategory: CategoryCountRow[]
    byEditor: EditorCountRow[]
  }
  quality: QualityRow
  efficiency: EfficiencyRow
  operation: OperationRow
  trend: TrendRow[]
}

const PIE_COLORS = ['#3b82f6', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6', '#64748b', '#06b6d4']

/** 指标卡片 */
function MetricCard({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-normal text-muted-foreground">{label}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-semibold">{value}</div>
        {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  )
}

/** 统计看板图表区：趋势、栏目分布、状态分布、质量与运营指标 */
export function StatsDashboard({ production, quality, efficiency, operation, trend }: StatsDashboardProps) {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="审核通过率" value={`${quality.passRate}%`} hint={`通过 ${quality.pass} 条`} />
        <MetricCard label="审核驳回率" value={`${quality.rejectRate}%`} hint={`驳回 ${quality.reject} 条`} />
        <MetricCard
          label="平均审核时长"
          value={`${efficiency.averageHours} 小时`}
          hint={`有效样本 ${efficiency.samples} 条`}
        />
        <MetricCard label="敏感词命中提交" value={quality.sensitiveHits} hint="提交审核时触发敏感词的内容数" />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>内容趋势（最近 14 天）</CardTitle>
        </CardHeader>
        <CardContent>
          {trend.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">暂无趋势数据</p>
          ) : (
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={trend} margin={{ top: 8, right: 16, bottom: 0, left: -12 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} allowDecimals={false} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="created" name="新建" stroke="#3b82f6" strokeWidth={2} />
                <Line type="monotone" dataKey="published" name="发布" stroke="#10b981" strokeWidth={2} />
                <Line type="monotone" dataKey="pv" name="PV" stroke="#f59e0b" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>栏目内容分布</CardTitle>
          </CardHeader>
          <CardContent>
            {production.byCategory.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">暂无栏目数据</p>
            ) : (
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={production.byCategory} margin={{ top: 8, right: 16, bottom: 0, left: -12 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} interval={0} angle={-15} textAnchor="end" height={60} />
                  <YAxis tick={{ fontSize: 12 }} allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="count" name="内容数" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>生产状态分布</CardTitle>
          </CardHeader>
          <CardContent>
            {production.byStatus.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">暂无状态数据</p>
            ) : (
              <ResponsiveContainer width="100%" height={280}>
                <PieChart>
                  <Pie
                    data={production.byStatus}
                    dataKey="count"
                    nameKey="label"
                    cx="50%"
                    cy="50%"
                    outerRadius={90}
                    label
                  >
                    {production.byStatus.map((row, index) => (
                      <Cell key={row.status} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <MetricCard label="总 PV" value={operation.pv} />
        <MetricCard label="总 UV" value={operation.uv} />
        <MetricCard label="点赞" value={operation.likes} />
        <MetricCard label="分享" value={operation.shares} />
        <MetricCard label="有效评论" value={operation.comments} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>热门内容（按 PV）</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {operation.topContents.length === 0 && <p className="py-6 text-sm text-muted-foreground">暂无统计数据</p>}
            {operation.topContents.map((item, index) => (
              <div key={item.contentId} className="flex items-center justify-between gap-3 text-sm">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="w-5 shrink-0 text-muted-foreground">{index + 1}</span>
                  <span className="truncate">{item.title}</span>
                </span>
                <span className="shrink-0 font-medium">{item.pv}</span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>编辑人产出</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {production.byEditor.length === 0 && <p className="py-6 text-sm text-muted-foreground">暂无产出数据</p>}
            {production.byEditor.map((item) => (
              <div key={item.userId} className="flex items-center justify-between gap-3 text-sm">
                <span className="truncate text-muted-foreground">{item.name}</span>
                <span className="shrink-0 font-medium">{item.count}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
