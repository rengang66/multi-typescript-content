<template>
  <div class="page-container">
    <a-card :bordered="false" class="page-card">
      <div class="table-toolbar">
        <div class="toolbar-left">
          <a-space wrap>
            <a-radio-group v-model:value="quickRange" button-style="solid" @change="handleQuickRange">
              <a-radio-button value="7">近 7 天</a-radio-button>
              <a-radio-button value="30">近 30 天</a-radio-button>
              <a-radio-button value="90">近 90 天</a-radio-button>
            </a-radio-group>
            <a-range-picker
              v-model:value="dateRange"
              value-format="YYYY-MM-DD"
              :allow-clear="false"
              @change="handleRangeChange"
            />
            <a-button type="primary" :loading="loading" @click="reloadCurrent">
              <ReloadOutlined />
              查询
            </a-button>
          </a-space>
        </div>
        <div class="toolbar-right">
          <a-button v-perm="'stats:export'" :loading="exporting" @click="handleExport">
            <DownloadOutlined />
            导出报表
          </a-button>
        </div>
      </div>

      <a-tabs v-model:active-key="activeTab" @change="handleTabChange">
        <!-- 生产统计 -->
        <a-tab-pane key="production" tab="生产统计">
          <a-spin :spinning="loading">
            <a-row :gutter="[12, 12]">
              <a-col v-for="card in productionCards" :key="card.title" :xs="12" :md="6">
                <a-card size="small"><a-statistic :title="card.title" :value="card.value" /></a-card>
              </a-col>
            </a-row>
            <a-row :gutter="[12, 12]" class="chart-row">
              <a-col :xs="24" :lg="14">
                <div class="chart-card">
                  <div class="chart-title">每日新增内容趋势</div>
                  <a-empty v-if="productionTrendEmpty" description="区间内暂无新增数据" />
                  <VChart v-else class="chart" :option="productionTrendOption" autoresize />
                </div>
              </a-col>
              <a-col :xs="24" :lg="10">
                <div class="chart-card">
                  <div class="chart-title">内容状态分布</div>
                  <a-empty v-if="!productionStatus.length" description="区间内暂无状态数据" />
                  <VChart v-else class="chart" :option="productionStatusOption" autoresize />
                </div>
              </a-col>
            </a-row>
            <a-row :gutter="[12, 12]" class="chart-row">
              <a-col :span="24">
                <div class="chart-card">
                  <div class="chart-title">栏目内容分布 Top 10</div>
                  <a-empty v-if="!productionCategory.length" description="区间内暂无栏目数据" />
                  <VChart v-else class="chart" :option="productionCategoryOption" autoresize />
                </div>
              </a-col>
            </a-row>
          </a-spin>
        </a-tab-pane>

        <!-- 质量统计 -->
        <a-tab-pane key="quality" tab="质量统计">
          <a-spin :spinning="loading">
            <a-row :gutter="[12, 12]">
              <a-col v-for="card in qualityCards" :key="card.title" :xs="12" :md="6">
                <a-card size="small"><a-statistic :title="card.title" :value="card.value" :suffix="card.suffix" /></a-card>
              </a-col>
            </a-row>
            <a-row :gutter="[12, 12]" class="chart-row">
              <a-col :xs="24" :lg="10">
                <div class="chart-card">
                  <div class="chart-title">审核结果占比</div>
                  <a-empty v-if="qualityAuditedTotal === 0" description="区间内暂无审核数据" />
                  <VChart v-else class="chart" :option="qualityResultOption" autoresize />
                </div>
              </a-col>
              <a-col :xs="24" :lg="14">
                <div class="chart-card">
                  <div class="chart-title">平均耗时（小时）</div>
                  <a-empty v-if="qualityAvgEmpty" description="区间内暂无耗时样本" />
                  <VChart v-else class="chart" :option="qualityDurationOption" autoresize />
                </div>
              </a-col>
            </a-row>
          </a-spin>
        </a-tab-pane>

        <!-- 运营统计 -->
        <a-tab-pane key="operation" tab="运营统计">
          <a-spin :spinning="loading">
            <a-row :gutter="[12, 12]">
              <a-col v-for="card in operationCards" :key="card.title" :xs="12" :md="6">
                <a-card size="small"><a-statistic :title="card.title" :value="card.value" /></a-card>
              </a-col>
            </a-row>
            <a-row :gutter="[12, 12]" class="chart-row">
              <a-col :span="24">
                <div class="chart-card">
                  <div class="chart-title">互动指标趋势</div>
                  <a-empty v-if="operationTrendEmpty" description="区间内暂无运营指标数据" />
                  <VChart v-else class="chart" :option="operationTrendOption" autoresize />
                </div>
              </a-col>
            </a-row>
            <a-row :gutter="[12, 12]" class="chart-row">
              <a-col :span="24">
                <div class="chart-card">
                  <div class="chart-title">浏览量 Top 10 内容</div>
                  <a-empty v-if="!operationTop.length" description="区间内暂无内容浏览数据" />
                  <VChart v-else class="chart" :option="operationTopOption" autoresize />
                </div>
              </a-col>
            </a-row>
          </a-spin>
        </a-tab-pane>

        <!-- 效率统计 -->
        <a-tab-pane key="efficiency" tab="效率统计">
          <a-spin :spinning="loading">
            <a-row :gutter="[12, 12]">
              <a-col v-for="card in efficiencyCards" :key="card.title" :xs="12" :md="6">
                <a-card size="small"><a-statistic :title="card.title" :value="card.value" :suffix="card.suffix" /></a-card>
              </a-col>
            </a-row>
            <a-row :gutter="[12, 12]" class="chart-row">
              <a-col :xs="24" :lg="12">
                <div class="chart-card">
                  <div class="chart-title">审核处理结果</div>
                  <a-empty v-if="efficiencyHandledTotal === 0" description="区间内暂无审核记录" />
                  <VChart v-else class="chart" :option="efficiencyResultOption" autoresize />
                </div>
              </a-col>
              <a-col :xs="24" :lg="12">
                <div class="chart-card">
                  <div class="chart-title">待办与超时</div>
                  <VChart class="chart" :option="efficiencyPendingOption" autoresize />
                </div>
              </a-col>
            </a-row>
          </a-spin>
        </a-tab-pane>

        <!-- 资源统计 -->
        <a-tab-pane key="resources" tab="资源统计">
          <a-spin :spinning="resourceLoading">
            <a-row :gutter="[12, 12]">
              <a-col :xs="12" :md="6">
                <a-card size="small"><a-statistic title="媒体文件总数" :value="resourceCount" /></a-card>
              </a-col>
              <a-col :xs="12" :md="6">
                <a-card size="small"><a-statistic title="占用空间" :value="formatSize(resourceBytes)" /></a-card>
              </a-col>
            </a-row>
            <a-row :gutter="[12, 12]" class="chart-row">
              <a-col :xs="24" :lg="12">
                <div class="chart-card">
                  <div class="chart-title">各类型文件数量</div>
                  <a-empty v-if="!resourceTypeCount.length" description="暂无媒体文件" />
                  <VChart v-else class="chart" :option="resourceCountOption" autoresize />
                </div>
              </a-col>
              <a-col :xs="24" :lg="12">
                <div class="chart-card">
                  <div class="chart-title">各类型占用空间（MB）</div>
                  <a-empty v-if="!resourceTypeBytes.length" description="暂无媒体文件" />
                  <VChart v-else class="chart" :option="resourceBytesOption" autoresize />
                </div>
              </a-col>
            </a-row>
          </a-spin>
        </a-tab-pane>
      </a-tabs>
    </a-card>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { message } from 'ant-design-vue';
import { DownloadOutlined, ReloadOutlined } from '@ant-design/icons-vue';
import dayjs from 'dayjs';
import { use } from 'echarts/core';
import { BarChart, LineChart, PieChart } from 'echarts/charts';
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import VChart from 'vue-echarts';
import {
  exportStats,
  fetchEfficiencyStats,
  fetchOperationStats,
  fetchProductionStats,
  fetchQualityStats,
  fetchResourceStats,
} from '@/api/stats';

// 按需注册 ECharts 组件
use([CanvasRenderer, LineChart, BarChart, PieChart, GridComponent, TooltipComponent, LegendComponent]);

/** 媒体类型中文映射 */
const MEDIA_TYPE_LABELS: Record<string, string> = {
  IMAGE: '图片',
  VIDEO: '视频',
  AUDIO: '音频',
  DOC: '文档',
};

/** 当前激活的统计 Tab */
const activeTab = ref<'production' | 'quality' | 'operation' | 'efficiency' | 'resources'>('production');

/** 快捷区间天数 */
const quickRange = ref('30');

/** 日期范围（value-format 为 YYYY-MM-DD） */
const dateRange = ref<any>([
  dayjs().subtract(29, 'day').format('YYYY-MM-DD'),
  dayjs().format('YYYY-MM-DD'),
]);

const loading = ref(false);
const resourceLoading = ref(false);
const exporting = ref(false);

const production = ref<Record<string, any> | null>(null);
const quality = ref<Record<string, any> | null>(null);
const operation = ref<Record<string, any> | null>(null);
const efficiency = ref<Record<string, any> | null>(null);
const resources = ref<Record<string, any> | null>(null);

/** 查询参数：起止日期 */
const rangeParams = computed<Record<string, unknown>>(() => {
  const [start, end] = (dateRange.value ?? []) as string[];
  return { start, end };
});

/** 生产统计趋势 */
const productionTrend = computed<Array<{ date: string; count: number }>>(
  () => (production.value?.trend ?? []) as Array<{ date: string; count: number }>,
);
/** 生产统计状态分布 */
const productionStatus = computed<Array<{ status: string; label: string; count: number }>>(
  () => (production.value?.byStatus ?? []) as Array<{ status: string; label: string; count: number }>,
);
/** 生产统计栏目分布（取前 10） */
const productionCategory = computed<Array<{ categoryName: string; count: number }>>(
  () => ((production.value?.byCategory ?? []) as Array<{ categoryName: string; count: number }>).slice(0, 10),
);
/** 趋势是否为空 */
const productionTrendEmpty = computed(() => !productionTrend.value.some((item) => Number(item.count) > 0));

/** 质量统计已审总数 */
const qualityAuditedTotal = computed(
  () => Number(quality.value?.approvedCount ?? 0) + Number(quality.value?.rejectedCount ?? 0),
);
/** 质量统计耗时是否为空 */
const qualityAvgEmpty = computed(
  () =>
    Number(quality.value?.auditSampleCount ?? 0) === 0 && Number(quality.value?.publishSampleCount ?? 0) === 0,
);

/** 运营统计 Top 内容 */
const operationTop = computed<Array<Record<string, any>>>(
  () => (operation.value?.topContents ?? []) as Array<Record<string, any>>,
);
/** 运营趋势是否为空 */
const operationTrendEmpty = computed(() => {
  const trend = (operation.value?.trend ?? []) as Array<Record<string, number>>;
  return !trend.some(
    (item) =>
      Number(item.views ?? 0) + Number(item.likes ?? 0) + Number(item.comments ?? 0) + Number(item.shares ?? 0) > 0,
  );
});

/** 效率统计已处理总数 */
const efficiencyHandledTotal = computed(
  () => Number(efficiency.value?.passCount ?? 0) + Number(efficiency.value?.rejectCount ?? 0),
);

/** 资源统计：文件数、字节数、按类型数量、按类型容量 */
const resourceCount = computed(() => Number(resources.value?.totalCount ?? 0));
const resourceBytes = computed(() => Number(resources.value?.totalBytes ?? 0));
const resourceTypeCount = computed<Array<{ type: string; count: number }>>(
  () => ((resources.value?.byType ?? []) as Array<{ type: string; count: number }>).filter((item) => item.count > 0),
);
const resourceTypeBytes = computed<Array<{ type: string; bytes: number }>>(
  () => ((resources.value?.byType ?? []) as Array<{ type: string; bytes: number }>).filter((item) => item.bytes > 0),
);

/** 生产统计指标卡 */
const productionCards = computed(() => {
  const byStatus = productionStatus.value;
  const countOf = (status: string) => Number(byStatus.find((item) => item.status === status)?.count ?? 0);
  return [
    { title: '内容总数', value: Number(production.value?.total ?? 0) },
    { title: '已发布', value: countOf('PUBLISHED') },
    { title: '审核中', value: countOf('AUDITING') },
    { title: '已驳回', value: countOf('REJECTED') },
  ];
});

/** 质量统计指标卡 */
const qualityCards = computed(() => [
  { title: '通过数', value: Number(quality.value?.approvedCount ?? 0), suffix: '' },
  { title: '驳回数', value: Number(quality.value?.rejectedCount ?? 0), suffix: '' },
  { title: '驳回率', value: Number(quality.value?.rejectedRate ?? 0), suffix: '%' },
  { title: '平均审核时长', value: Number(quality.value?.avgAuditHours ?? 0), suffix: 'h' },
  { title: '平均发布耗时', value: Number(quality.value?.avgPublishHours ?? 0), suffix: 'h' },
]);

/** 运营统计指标卡 */
const operationCards = computed(() => {
  const summary = (operation.value?.summary ?? {}) as Record<string, number>;
  return [
    { title: '浏览量', value: Number(summary.views ?? 0) },
    { title: '点赞数', value: Number(summary.likes ?? 0) },
    { title: '评论数', value: Number(summary.comments ?? 0) },
    { title: '分享数', value: Number(summary.shares ?? 0) },
  ];
});

/** 效率统计指标卡 */
const efficiencyCards = computed(() => [
  { title: '待审任务', value: Number(efficiency.value?.pendingCount ?? 0), suffix: '' },
  { title: '超时未审', value: Number(efficiency.value?.overdueCount ?? 0), suffix: '' },
  { title: '区间任务数', value: Number(efficiency.value?.totalTasks ?? 0), suffix: '' },
  { title: '审核通过率', value: Number(efficiency.value?.passRate ?? 0), suffix: '%' },
]);

/** 生产-每日新增趋势图配置 */
const productionTrendOption = computed<Record<string, any>>(() => ({
  tooltip: { trigger: 'axis' },
  grid: { left: 40, right: 20, top: 30, bottom: 40 },
  xAxis: { type: 'category', data: productionTrend.value.map((item) => item.date), boundaryGap: false },
  yAxis: { type: 'value', minInterval: 1 },
  series: [
    {
      name: '新增内容',
      type: 'line',
      smooth: true,
      areaStyle: { opacity: 0.15 },
      data: productionTrend.value.map((item) => Number(item.count)),
    },
  ],
}));

/** 生产-状态分布饼图配置 */
const productionStatusOption = computed<Record<string, any>>(() => ({
  tooltip: { trigger: 'item' },
  legend: { bottom: 0 },
  series: [
    {
      name: '状态分布',
      type: 'pie',
      radius: ['45%', '70%'],
      avoidLabelOverlap: true,
      data: productionStatus.value.map((item) => ({ name: item.label, value: Number(item.count) })),
    },
  ],
}));

/** 生产-栏目分布条形图配置 */
const productionCategoryOption = computed<Record<string, any>>(() => ({
  tooltip: { trigger: 'axis' },
  grid: { left: 110, right: 30, top: 20, bottom: 30 },
  xAxis: { type: 'value', minInterval: 1 },
  yAxis: { type: 'category', data: productionCategory.value.map((item) => item.categoryName) },
  series: [
    {
      name: '内容数',
      type: 'bar',
      barMaxWidth: 18,
      itemStyle: { color: '#1677ff' },
      data: productionCategory.value.map((item) => Number(item.count)),
    },
  ],
}));

/** 质量-审核结果饼图配置 */
const qualityResultOption = computed<Record<string, any>>(() => ({
  tooltip: { trigger: 'item' },
  legend: { bottom: 0 },
  series: [
    {
      name: '审核结果',
      type: 'pie',
      radius: ['45%', '70%'],
      data: [
        { name: '通过', value: Number(quality.value?.approvedCount ?? 0), itemStyle: { color: '#52c41a' } },
        { name: '驳回', value: Number(quality.value?.rejectedCount ?? 0), itemStyle: { color: '#ff4d4f' } },
      ],
    },
  ],
}));

/** 质量-平均耗时条形图配置 */
const qualityDurationOption = computed<Record<string, any>>(() => ({
  tooltip: { trigger: 'axis' },
  grid: { left: 60, right: 30, top: 20, bottom: 40 },
  xAxis: { type: 'category', data: ['平均审核时长', '平均发布耗时'] },
  yAxis: { type: 'value' },
  series: [
    {
      name: '小时',
      type: 'bar',
      barMaxWidth: 48,
      itemStyle: { color: '#faad14' },
      data: [Number(quality.value?.avgAuditHours ?? 0), Number(quality.value?.avgPublishHours ?? 0)],
    },
  ],
}));

/** 运营-互动指标趋势配置 */
const operationTrendOption = computed<Record<string, any>>(() => {
  const trend = (operation.value?.trend ?? []) as Array<Record<string, any>>;
  return {
    tooltip: { trigger: 'axis' },
    legend: { bottom: 0 },
    grid: { left: 50, right: 20, top: 30, bottom: 56 },
    xAxis: { type: 'category', data: trend.map((item) => item.date), boundaryGap: false },
    yAxis: { type: 'value', minInterval: 1 },
    series: [
      { name: '浏览量', type: 'line', smooth: true, data: trend.map((item) => Number(item.views ?? 0)) },
      { name: '点赞数', type: 'line', smooth: true, data: trend.map((item) => Number(item.likes ?? 0)) },
      { name: '评论数', type: 'line', smooth: true, data: trend.map((item) => Number(item.comments ?? 0)) },
      { name: '分享数', type: 'line', smooth: true, data: trend.map((item) => Number(item.shares ?? 0)) },
    ],
  };
});

/** 运营-Top 内容浏览量条形图配置 */
const operationTopOption = computed<Record<string, any>>(() => ({
  tooltip: { trigger: 'axis' },
  grid: { left: 160, right: 30, top: 20, bottom: 30 },
  xAxis: { type: 'value', minInterval: 1 },
  yAxis: {
    type: 'category',
    data: operationTop.value.map((item) => item.title).reverse(),
    axisLabel: { width: 140, overflow: 'truncate' },
  },
  series: [
    {
      name: '浏览量',
      type: 'bar',
      barMaxWidth: 16,
      itemStyle: { color: '#722ed1' },
      data: operationTop.value.map((item) => Number(item.views ?? 0)).reverse(),
    },
  ],
}));

/** 效率-审核结果饼图配置 */
const efficiencyResultOption = computed<Record<string, any>>(() => ({
  tooltip: { trigger: 'item' },
  legend: { bottom: 0 },
  series: [
    {
      name: '审核结果',
      type: 'pie',
      radius: ['45%', '70%'],
      data: [
        { name: '通过', value: Number(efficiency.value?.passCount ?? 0), itemStyle: { color: '#52c41a' } },
        { name: '驳回', value: Number(efficiency.value?.rejectCount ?? 0), itemStyle: { color: '#ff4d4f' } },
      ],
    },
  ],
}));

/** 效率-待办与超时条形图配置 */
const efficiencyPendingOption = computed<Record<string, any>>(() => ({
  tooltip: { trigger: 'axis' },
  grid: { left: 60, right: 30, top: 20, bottom: 40 },
  xAxis: { type: 'category', data: ['待审任务', '超时未审', '区间任务数'] },
  yAxis: { type: 'value', minInterval: 1 },
  series: [
    {
      name: '任务数',
      type: 'bar',
      barMaxWidth: 48,
      itemStyle: { color: '#13c2c2' },
      data: [
        Number(efficiency.value?.pendingCount ?? 0),
        Number(efficiency.value?.overdueCount ?? 0),
        Number(efficiency.value?.totalTasks ?? 0),
      ],
    },
  ],
}));

/** 资源-各类型文件数量饼图配置 */
const resourceCountOption = computed<Record<string, any>>(() => ({
  tooltip: { trigger: 'item' },
  legend: { bottom: 0 },
  series: [
    {
      name: '文件数量',
      type: 'pie',
      radius: ['45%', '70%'],
      data: resourceTypeCount.value.map((item) => ({
        name: MEDIA_TYPE_LABELS[item.type] ?? item.type,
        value: Number(item.count),
      })),
    },
  ],
}));

/** 资源-各类型占用空间条形图配置 */
const resourceBytesOption = computed<Record<string, any>>(() => ({
  tooltip: { trigger: 'axis' },
  grid: { left: 70, right: 30, top: 20, bottom: 40 },
  xAxis: { type: 'category', data: resourceTypeBytes.value.map((item) => MEDIA_TYPE_LABELS[item.type] ?? item.type) },
  yAxis: { type: 'value', name: 'MB' },
  series: [
    {
      name: '占用空间',
      type: 'bar',
      barMaxWidth: 48,
      itemStyle: { color: '#2f54eb' },
      data: resourceTypeBytes.value.map((item) => Number((item.bytes / 1024 / 1024).toFixed(2))),
    },
  ],
}));

/**
 * 字节数格式化为可读容量。
 * @param bytes 字节数
 */
function formatSize(bytes?: number): string {
  const size = Number(bytes ?? 0);
  if (!size) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = size;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }
  return `${index === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[index]}`;
}

/**
 * 加载指定 Tab 的统计数据。
 * @param tab 统计类型
 */
async function loadTab(tab: string) {
  if (tab === 'resources') {
    resourceLoading.value = true;
    try {
      resources.value = (await fetchResourceStats()) ?? {};
    } catch {
      resources.value = null;
    } finally {
      resourceLoading.value = false;
    }
    return;
  }

  loading.value = true;
  try {
    if (tab === 'production') production.value = (await fetchProductionStats(rangeParams.value)) ?? {};
    else if (tab === 'quality') quality.value = (await fetchQualityStats(rangeParams.value)) ?? {};
    else if (tab === 'operation') operation.value = (await fetchOperationStats(rangeParams.value)) ?? {};
    else if (tab === 'efficiency') efficiency.value = (await fetchEfficiencyStats(rangeParams.value)) ?? {};
  } catch {
    if (tab === 'production') production.value = null;
    else if (tab === 'quality') quality.value = null;
    else if (tab === 'operation') operation.value = null;
    else if (tab === 'efficiency') efficiency.value = null;
  } finally {
    loading.value = false;
  }
}

/** 重新加载当前 Tab */
function reloadCurrent() {
  loadTab(activeTab.value);
}

/**
 * Tab 切换时加载对应数据。
 * @param key 当前 Tab
 */
function handleTabChange(key: string | number) {
  loadTab(String(key));
}

/** 快捷区间切换 */
function handleQuickRange() {
  const days = Number(quickRange.value);
  dateRange.value = [dayjs().subtract(days - 1, 'day').format('YYYY-MM-DD'), dayjs().format('YYYY-MM-DD')];
  reloadCurrent();
}

/** 自定义日期变化 */
function handleRangeChange() {
  reloadCurrent();
}

/** 导出统计报表 */
async function handleExport() {
  exporting.value = true;
  try {
    await exportStats({ ...rangeParams.value });
    message.success('导出已开始，请稍候留意浏览器下载');
  } finally {
    exporting.value = false;
  }
}

onMounted(() => {
  loadTab('production');
});
</script>

<style scoped>
.chart-row {
  margin-top: 12px;
}
.chart-card {
  height: 100%;
  padding: 12px;
  border: 1px solid #f0f0f0;
  border-radius: 8px;
}
.chart-title {
  font-weight: 500;
  margin-bottom: 8px;
}
.chart {
  height: 280px;
  width: 100%;
}
</style>
