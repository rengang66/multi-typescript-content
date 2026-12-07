<template>
  <div class="page-container">
    <a-card :bordered="false" class="page-card">
      <ProTable
        :columns="columns"
        :data-source="list"
        :loading="loading"
        :total="total"
        :page="query.page"
        :page-size="query.pageSize"
        @page-change="handlePageChange"
      >
        <template #toolbar>
          <a-space wrap>
            <a-button :loading="loading" @click="loadList">
              <ReloadOutlined />
              刷新
            </a-button>
          </a-space>
        </template>
        <template #search>
          <a-space wrap>
            <a-input
              v-model:value="query.action"
              placeholder="动作，如 media.upload"
              allow-clear
              class="log-action"
              @press-enter="handleSearch"
            />
            <a-range-picker v-model:value="dateRange" value-format="YYYY-MM-DD" class="log-range" @change="handleSearch" />
            <a-input-search
              v-model:value="query.keyword"
              placeholder="搜索用户/对象/动作"
              allow-clear
              class="log-search"
              @search="handleSearch"
            />
            <a-button v-perm="'log:export'" :loading="exporting" @click="handleExport">
              <DownloadOutlined />
              导出
            </a-button>
          </a-space>
        </template>
        <template #bodyCell="{ column, record }">
          <template v-if="column.dataIndex === 'createdAt'">
            {{ formatTime(record.createdAt) }}
          </template>
          <template v-else-if="column.dataIndex === 'action'">
            <a-tag color="blue">{{ record.action }}</a-tag>
          </template>
          <template v-else-if="column.dataIndex === 'username'">
            {{ record.username || '匿名' }}
          </template>
          <template v-else-if="column.dataIndex === 'target'">
            <span class="text-muted">{{ record.target || '-' }}</span>
          </template>
        </template>
      </ProTable>
    </a-card>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { message } from 'ant-design-vue';
import { DownloadOutlined, ReloadOutlined } from '@ant-design/icons-vue';
import dayjs from 'dayjs';
import ProTable from '@/components/ProTable.vue';
import { exportOperationLogs, fetchOperationLogs } from '@/api/system';

/** 日志记录 */
interface LogRecord {
  id: string;
  userId?: string;
  username?: string;
  ip?: string;
  action: string;
  target?: string;
  createdAt?: string;
  [key: string]: any;
}

/** 表格列定义 */
const columns: Array<Record<string, any>> = [
  { title: '操作时间', dataIndex: 'createdAt', key: 'createdAt', width: 180 },
  { title: '操作人', dataIndex: 'username', key: 'username', width: 140 },
  { title: 'IP', dataIndex: 'ip', key: 'ip', width: 150 },
  { title: '动作', dataIndex: 'action', key: 'action', width: 200 },
  { title: '操作对象', dataIndex: 'target', key: 'target', width: 240 },
];

const query = reactive<{ page: number; pageSize: number; keyword?: string; action?: string }>({
  page: 1,
  pageSize: 20,
  keyword: undefined,
  action: undefined,
});

const dateRange = ref<any>(null);
const list = ref<LogRecord[]>([]);
const total = ref(0);
const loading = ref(false);
const exporting = ref(false);

/**
 * 时间格式化。
 * @param value 时间值
 */
function formatTime(value?: string): string {
  return value ? dayjs(value).format('YYYY-MM-DD HH:mm:ss') : '-';
}

/**
 * 组装日期范围查询参数（起止按整天边界）。
 */
function rangeParams(): Record<string, unknown> {
  const range = (dateRange.value ?? []) as string[];
  if (!range.length) return {};
  return {
    start: dayjs(range[0]).startOf('day').toISOString(),
    end: dayjs(range[1]).endOf('day').toISOString(),
  };
}

/** 加载操作日志 */
async function loadList() {
  loading.value = true;
  try {
    const result = await fetchOperationLogs({
      page: query.page,
      pageSize: query.pageSize,
      keyword: query.keyword?.trim() || undefined,
      action: query.action?.trim() || undefined,
      ...rangeParams(),
    });
    list.value = (result?.list ?? []) as LogRecord[];
    total.value = Number(result?.total ?? 0);
  } catch {
    list.value = [];
    total.value = 0;
  } finally {
    loading.value = false;
  }
}

/** 筛选查询 */
function handleSearch() {
  query.page = 1;
  loadList();
}

/**
 * 分页变化处理。
 * @param page 当前页
 * @param pageSize 每页条数
 */
function handlePageChange(page: number, pageSize: number) {
  query.page = page;
  query.pageSize = pageSize;
  loadList();
}

/** 导出操作日志 */
async function handleExport() {
  exporting.value = true;
  try {
    await exportOperationLogs({
      keyword: query.keyword?.trim() || undefined,
      action: query.action?.trim() || undefined,
      ...rangeParams(),
    });
    message.success('导出已开始，请留意浏览器下载');
  } finally {
    exporting.value = false;
  }
}

onMounted(loadList);
</script>

<style scoped>
.log-action {
  width: 200px;
}
.log-range {
  width: 240px;
}
.log-search {
  width: 220px;
}
</style>
