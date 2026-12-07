<template>
  <div class="page-container">
    <div class="page-card">
      <ProTable
        :columns="columns"
        :data-source="list"
        :loading="loading"
        :total="total"
        :page="page"
        :page-size="pageSize"
        @page-change="handlePageChange"
      >
        <template #toolbar>
          <a-space>
            <a-button :loading="loading" @click="load">刷新</a-button>
            <span class="form-tip">失败记录最多自动重试 3 次</span>
          </a-space>
        </template>
        <template #search>
          <a-space>
            <a-select
              v-model:value="filters.status"
              :options="statusOptions"
              style="width: 140px"
              @change="handleSearch"
            />
            <a-select
              v-model:value="filters.channel"
              :options="channelFilterOptions"
              style="width: 150px"
              @change="handleSearch"
            />
            <a-input-search
              v-model:value="filters.keyword"
              placeholder="搜索内容标题"
              allow-clear
              style="width: 220px"
              @search="handleSearch"
            />
          </a-space>
        </template>
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'title'">
            <a class="link-text" @click="goPreview(record)">{{ record.content?.title || '-' }}</a>
          </template>
          <template v-else-if="column.key === 'channel'">
            <a-tag color="blue">{{ channelLabel(record.channel) }}</a-tag>
          </template>
          <template v-else-if="column.key === 'actionType'">
            {{ record.action === 'OFFLINE' ? '下线' : '发布' }}
          </template>
          <template v-else-if="column.key === 'status'">
            <StatusTag :status="record.status" />
          </template>
          <template v-else-if="column.key === 'retryCount'">
            {{ record.retryCount ?? 0 }} / 3
          </template>
          <template v-else-if="column.key === 'nextRetryAt'">
            {{ formatTime(record.nextRetryAt) }}
          </template>
          <template v-else-if="column.key === 'message'">
            <a-tooltip v-if="record.message" :title="record.message">
              <span class="ellipsis-text">{{ record.message }}</span>
            </a-tooltip>
            <span v-else class="text-muted">-</span>
          </template>
          <template v-else-if="column.key === 'createdAt'">
            {{ formatTime(record.createdAt) }}
          </template>
          <template v-else-if="column.key === 'operation'">
            <a-button
              v-if="canRetry(record)"
              v-perm="'publish:retry'"
              type="link"
              size="small"
              :loading="retryingId === record.id"
              @click="confirmRetry(record)"
            >
              重试
            </a-button>
            <span v-else class="text-muted">-</span>
          </template>
        </template>
      </ProTable>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { Modal, message } from 'ant-design-vue';
import dayjs from 'dayjs';
import ProTable from '@/components/ProTable.vue';
import StatusTag from '@/components/StatusTag.vue';
import { fetchPublishRecords, retryPublish } from '@/api/publish';

const router = useRouter();

const loading = ref(false);
const retryingId = ref('');
const list = ref<Array<Record<string, any>>>([]);
const total = ref(0);
const page = ref(1);
const pageSize = ref(10);

/** 筛选条件 */
const filters = reactive({ status: undefined as string | undefined, channel: undefined as string | undefined, keyword: '' });

/** 表格列定义 */
const columns: Array<Record<string, unknown>> = [
  { title: '内容标题', key: 'title', width: 240 },
  { title: '渠道', key: 'channel', dataIndex: 'channel', width: 110 },
  { title: '动作', key: 'actionType', width: 90 },
  { title: '状态', key: 'status', dataIndex: 'status', width: 100 },
  { title: '重试次数', key: 'retryCount', width: 100 },
  { title: '下次重试', key: 'nextRetryAt', width: 170 },
  { title: '错误信息', key: 'message', width: 220, ellipsis: true },
  { title: '创建时间', key: 'createdAt', width: 170 },
  { title: '操作', key: 'operation', width: 100, fixed: 'right' },
];

/** 状态筛选项 */
const statusOptions = [
  { label: '全部状态', value: '' },
  { label: '待处理', value: 'PENDING' },
  { label: '成功', value: 'SUCCESS' },
  { label: '失败', value: 'FAILED' },
];

/** 渠道筛选项 */
const channelFilterOptions = [
  { label: '全部渠道', value: '' },
  { label: 'Web 站点', value: 'WEB' },
  { label: 'App', value: 'APP' },
  { label: '小程序', value: 'MINI' },
  { label: 'H5', value: 'H5' },
  { label: '第三方', value: 'THIRD' },
];

/**
 * 加载发布记录分页列表。
 */
async function load() {
  loading.value = true;
  try {
    const result = await fetchPublishRecords({
      page: page.value,
      pageSize: pageSize.value,
      status: filters.status || undefined,
      channel: filters.channel || undefined,
      keyword: filters.keyword || undefined,
    });
    list.value = result.list ?? [];
    total.value = result.total ?? 0;
  } finally {
    loading.value = false;
  }
}

/**
 * 分页变化后重新加载。
 * @param current 当前页
 * @param size 每页条数
 */
function handlePageChange(current: number, size: number) {
  page.value = current;
  pageSize.value = size;
  load();
}

/** 筛选条件变化后从第一页重新查询 */
function handleSearch() {
  page.value = 1;
  load();
}

/**
 * 渠道中文名。
 * @param code 渠道编码
 */
function channelLabel(code?: string) {
  const map: Record<string, string> = { WEB: 'Web 站点', APP: 'App', MINI: '小程序', H5: 'H5', THIRD: '第三方' };
  return map[code ?? ''] ?? code ?? '-';
}

/**
 * 格式化时间。
 * @param value 时间字符串
 */
function formatTime(value?: string) {
  return value ? dayjs(value).format('YYYY-MM-DD HH:mm') : '-';
}

/**
 * 判断记录是否允许重试（失败且未达上限）。
 * @param record 发布记录
 */
function canRetry(record: Record<string, any>) {
  return record.status === 'FAILED' && Number(record.retryCount ?? 0) < 3;
}

/**
 * 跳转内容预览页。
 * @param record 发布记录
 */
function goPreview(record: Record<string, any>) {
  const contentId = record.content?.id ?? record.contentId;
  if (!contentId) {
    message.warning('内容不存在');
    return;
  }
  router.push(`/content/preview/${contentId}`);
}

/**
 * 重试发布（二次确认）。
 * @param record 发布记录
 */
function confirmRetry(record: Record<string, any>) {
  Modal.confirm({
    title: '确认重试该发布记录？',
    content: `渠道「${channelLabel(record.channel)}」将重新执行${record.action === 'OFFLINE' ? '下线' : '发布'}。`,
    okText: '重试',
    cancelText: '取消',
    async onOk() {
      retryingId.value = String(record.id);
      try {
        await retryPublish(String(record.id));
        message.success('已触发重试');
        await load();
      } finally {
        retryingId.value = '';
      }
    },
  });
}

onMounted(load);
</script>

<style scoped>
.link-text {
  color: #1677ff;
  cursor: pointer;
}
.ellipsis-text {
  display: inline-block;
  max-width: 200px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  vertical-align: bottom;
}
</style>
