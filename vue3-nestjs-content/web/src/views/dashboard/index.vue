<template>
  <div class="dashboard">
    <div class="page-card dashboard-header">
      <div class="header-title">数据看板</div>
      <div class="header-actions">
        <a-radio-group v-model:value="rangeDays" size="small" button-style="solid">
          <a-radio-button :value="7">近 7 天</a-radio-button>
          <a-radio-button :value="30">近 30 天</a-radio-button>
        </a-radio-group>
        <a-button size="small" :loading="loading" @click="load">刷新</a-button>
      </div>
    </div>

    <a-alert
      v-if="errorMsg"
      class="dashboard-alert"
      type="error"
      show-icon
      :message="errorMsg"
    >
      <template #action>
        <a-button size="small" type="link" @click="load">重试</a-button>
      </template>
    </a-alert>

    <a-spin :spinning="loading">
      <a-row :gutter="16" class="card-row">
        <a-col :xs="24" :sm="12" :lg="6">
          <div class="page-card stat-card">
            <a-statistic title="内容总数" :value="cards.contentTotal" />
            <div class="stat-tip">全部未删除内容</div>
          </div>
        </a-col>
        <a-col :xs="24" :sm="12" :lg="6">
          <div class="page-card stat-card">
            <a-statistic title="已发布" :value="cards.publishedCount" :value-style="{ color: '#52c41a' }" />
            <div class="stat-tip">当前处于已发布状态</div>
          </div>
        </a-col>
        <a-col :xs="24" :sm="12" :lg="6">
          <div class="page-card stat-card">
            <a-statistic title="待审核" :value="cards.pendingAuditCount" :value-style="{ color: '#fa8c16' }" />
            <div class="stat-tip">待提交 + 审核中</div>
          </div>
        </a-col>
        <a-col :xs="24" :sm="12" :lg="6">
          <div class="page-card stat-card">
            <a-statistic title="本周新增" :value="cards.weeklyNew" :value-style="{ color: '#1677ff' }" />
            <div class="stat-tip">近 7 天新建内容</div>
          </div>
        </a-col>
      </a-row>

      <a-row :gutter="16" class="card-row">
        <a-col :xs="24" :lg="16">
          <div class="page-card">
            <div class="chart-title">新增 / 发布趋势</div>
            <VChart v-if="trend.length" class="chart" :option="trendOption" autoresize />
            <a-empty v-else class="chart-empty" description="暂无趋势数据" />
          </div>
        </a-col>
        <a-col :xs="24" :lg="8">
          <div class="page-card">
            <div class="chart-title">内容状态分布</div>
            <VChart v-if="statusDistribution.length" class="chart" :option="statusOption" autoresize />
            <a-empty v-else class="chart-empty" description="暂无状态数据" />
          </div>
        </a-col>
      </a-row>

      <a-row :gutter="16" class="card-row">
        <a-col :xs="24" :lg="14">
          <div class="page-card">
            <div class="chart-title">热门内容 Top10</div>
            <a-table
              :columns="topColumns"
              :data-source="topContents"
              :pagination="false"
              :loading="loading"
              row-key="contentId"
              size="middle"
            >
              <template #bodyCell="{ column, record }">
                <template v-if="column.key === 'title'">
                  <a class="top-title" @click="goPreview(record.contentId)">{{ record.title }}</a>
                </template>
                <template v-else-if="column.key === 'status'">
                  <StatusTag :status="String(record.status ?? '')" />
                </template>
              </template>
              <template #emptyText>
                <a-empty description="暂无访问数据" />
              </template>
            </a-table>
          </div>
        </a-col>
        <a-col :xs="24" :lg="10">
          <div class="page-card">
            <div class="chart-title">发布渠道分布</div>
            <VChart v-if="channelDistribution.length" class="chart" :option="channelOption" autoresize />
            <a-empty v-else class="chart-empty" description="暂无渠道发布数据" />
          </div>
        </a-col>
      </a-row>
    </a-spin>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import dayjs from 'dayjs';
import { use } from 'echarts/core';
import { BarChart, LineChart, PieChart } from 'echarts/charts';
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import VChart from 'vue-echarts';
import StatusTag from '@/components/StatusTag.vue';
import { fetchDashboard } from '@/api/stats';

/** 注册看板所需的 ECharts 按需组件 */
use([LineChart, PieChart, BarChart, GridComponent, TooltipComponent, LegendComponent, CanvasRenderer]);

/** 看板卡片指标 */
interface DashboardCards {
  contentTotal: number;
  publishedCount: number;
  pendingAuditCount: number;
  weeklyNew: number;
}

/** 按天趋势项 */
interface TrendItem {
  date: string;
  created: number;
  published: number;
}

/** 状态分布项 */
interface StatusItem {
  status: string;
  label: string;
  count: number;
}

/** 渠道分布项 */
interface ChannelItem {
  channel: string;
  label: string;
  count: number;
}

const router = useRouter();
/** 统计天数：7 / 30 */
const rangeDays = ref(7);
const loading = ref(false);
const errorMsg = ref('');
const cards = ref<DashboardCards>({ contentTotal: 0, publishedCount: 0, pendingAuditCount: 0, weeklyNew: 0 });
const trend = ref<TrendItem[]>([]);
const statusDistribution = ref<StatusItem[]>([]);
const topContents = ref<Array<Record<string, any>>>([]);
const channelDistribution = ref<ChannelItem[]>([]);

/** Top 内容表格列 */
const topColumns: Array<Record<string, any>> = [
  { title: '标题', dataIndex: 'title', key: 'title', ellipsis: true },
  { title: '状态', dataIndex: 'status', key: 'status', width: 100 },
  { title: '浏览', dataIndex: 'views', key: 'views', width: 90, align: 'right' },
  { title: '点赞', dataIndex: 'likes', key: 'likes', width: 90, align: 'right' },
  { title: '评论', dataIndex: 'comments', key: 'comments', width: 90, align: 'right' },
  { title: '分享', dataIndex: 'shares', key: 'shares', width: 90, align: 'right' },
];

/** 趋势折线图配置 */
const trendOption = computed<Record<string, any>>(() => ({
  tooltip: { trigger: 'axis' },
  legend: { data: ['新增内容', '发布内容'], right: 0 },
  grid: { left: 40, right: 20, top: 40, bottom: 30 },
  xAxis: {
    type: 'category',
    boundaryGap: false,
    data: trend.value.map((item) => dayjs(item.date).format('MM-DD')),
  },
  yAxis: { type: 'value', minInterval: 1 },
  series: [
    {
      name: '新增内容',
      type: 'line',
      smooth: true,
      showSymbol: false,
      areaStyle: { opacity: 0.12 },
      data: trend.value.map((item) => item.created),
    },
    {
      name: '发布内容',
      type: 'line',
      smooth: true,
      showSymbol: false,
      areaStyle: { opacity: 0.12 },
      data: trend.value.map((item) => item.published),
    },
  ],
}));

/** 状态分布环图配置 */
const statusOption = computed<Record<string, any>>(() => ({
  tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
  legend: { bottom: 0, type: 'scroll' },
  series: [
    {
      name: '状态分布',
      type: 'pie',
      radius: ['45%', '70%'],
      center: ['50%', '45%'],
      avoidLabelOverlap: true,
      itemStyle: { borderRadius: 4, borderColor: '#fff', borderWidth: 2 },
      label: { show: false },
      data: statusDistribution.value.map((item) => ({ name: item.label, value: item.count })),
    },
  ],
}));

/** 渠道分布柱状图配置 */
const channelOption = computed<Record<string, any>>(() => ({
  tooltip: { trigger: 'axis' },
  grid: { left: 40, right: 20, top: 30, bottom: 30 },
  xAxis: { type: 'category', data: channelDistribution.value.map((item) => item.label) },
  yAxis: { type: 'value', minInterval: 1 },
  series: [
    {
      name: '发布次数',
      type: 'bar',
      barMaxWidth: 40,
      itemStyle: { borderRadius: [4, 4, 0, 0] },
      data: channelDistribution.value.map((item) => item.count),
    },
  ],
}));

/**
 * 加载看板聚合数据。
 */
async function load() {
  loading.value = true;
  errorMsg.value = '';
  try {
    const end = dayjs();
    const start = end.subtract(rangeDays.value - 1, 'day');
    const data = (await fetchDashboard({
      start: start.format('YYYY-MM-DD'),
      end: end.format('YYYY-MM-DD'),
    })) as Record<string, any>;

    cards.value = {
      contentTotal: Number(data?.cards?.contentTotal ?? 0),
      publishedCount: Number(data?.cards?.publishedCount ?? 0),
      pendingAuditCount: Number(data?.cards?.pendingAuditCount ?? 0),
      weeklyNew: Number(data?.cards?.weeklyNew ?? 0),
    };
    trend.value = Array.isArray(data?.trend) ? (data.trend as TrendItem[]) : [];
    statusDistribution.value = Array.isArray(data?.statusDistribution)
      ? (data.statusDistribution as StatusItem[])
      : [];
    topContents.value = Array.isArray(data?.topContents) ? (data.topContents as Array<Record<string, any>>) : [];
    channelDistribution.value = Array.isArray(data?.channelDistribution)
      ? (data.channelDistribution as ChannelItem[])
      : [];
  } catch (error) {
    errorMsg.value = (error as Error).message || '看板数据加载失败';
    cards.value = { contentTotal: 0, publishedCount: 0, pendingAuditCount: 0, weeklyNew: 0 };
    trend.value = [];
    statusDistribution.value = [];
    topContents.value = [];
    channelDistribution.value = [];
  } finally {
    loading.value = false;
  }
}

/**
 * 跳转到内容预览页。
 * @param contentId 内容 id
 */
function goPreview(contentId: string) {
  if (!contentId) return;
  router.push(`/content/preview/${contentId}`);
}

/** 统计天数变化后重新加载 */
watch(rangeDays, load);

onMounted(load);
</script>

<style scoped>
.dashboard-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}
.header-title {
  font-size: 16px;
  font-weight: 600;
}
.header-actions {
  display: flex;
  align-items: center;
  gap: 12px;
}
.dashboard-alert {
  margin-bottom: 16px;
}
.card-row {
  margin-bottom: 16px;
}
.stat-card {
  height: 100%;
}
.stat-tip {
  margin-top: 8px;
  font-size: 12px;
  color: rgba(0, 0, 0, 0.45);
}
.chart-title {
  font-size: 14px;
  font-weight: 600;
  margin-bottom: 12px;
}
.chart {
  height: 300px;
  width: 100%;
}
.chart-empty {
  padding: 48px 0;
}
.top-title {
  color: #1677ff;
}
</style>
