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
        row-key="taskId"
        @page-change="handlePageChange"
      >
        <template #toolbar>
          <a-space>
            <a-button type="primary" :loading="loading" @click="load">刷新</a-button>
            <span class="form-tip">共 {{ total }} 条待办审核任务</span>
          </a-space>
        </template>
        <template #search>
          <a-input-search
            v-model:value="keyword"
            placeholder="搜索内容标题"
            allow-clear
            style="width: 240px"
            @search="handleSearch"
          />
        </template>
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'title'">
            <a class="link-text" @click="goPreview(record)">{{ record.content?.title || '-' }}</a>
          </template>
          <template v-else-if="column.key === 'category'">
            {{ record.content?.categoryName || '-' }}
          </template>
          <template v-else-if="column.key === 'node'">
            <span>{{ record.node || '-' }}</span>
            <a-tag :color="record.mode === 'SIGN' ? 'blue' : 'purple'" class="node-mode-tag">
              {{ record.mode === 'SIGN' ? '会签' : '或签' }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'timeoutAt'">
            <span :class="{ 'text-danger': isOverdue(record.timeoutAt) }">
              {{ formatTime(record.timeoutAt) }}
            </span>
            <a-tag v-if="isOverdue(record.timeoutAt)" color="red" class="node-mode-tag">已超时</a-tag>
          </template>
          <template v-else-if="column.key === 'createdAt'">
            {{ formatTime(record.createdAt) }}
          </template>
          <template v-else-if="column.key === 'action'">
            <a-space>
              <a-button v-perm="'audit:pass'" type="link" size="small" @click="openAudit(record, 'pass')">
                通过
              </a-button>
              <a-button v-perm="'audit:reject'" type="link" size="small" danger @click="openAudit(record, 'reject')">
                驳回
              </a-button>
              <a-button type="link" size="small" @click="openRecords(record)">审核记录</a-button>
              <a-button type="link" size="small" @click="goPreview(record)">预览</a-button>
            </a-space>
          </template>
        </template>
      </ProTable>
    </div>

    <a-modal
      v-model:open="auditOpen"
      :title="actionType === 'pass' ? '审核通过' : '审核驳回'"
      :confirm-loading="submitting"
      ok-text="提交"
      cancel-text="取消"
      @ok="submitAudit"
    >
      <a-form layout="vertical">
        <a-form-item label="内容标题">
          <span>{{ currentTask?.content?.title || '-' }}</span>
        </a-form-item>
        <a-form-item :label="actionType === 'pass' ? '审核意见（选填）' : '驳回意见（必填）'" required>
          <a-textarea
            v-model:value="comment"
            :rows="4"
            :maxlength="200"
            show-count
            placeholder="请填写审核意见"
          />
        </a-form-item>
      </a-form>
    </a-modal>

    <a-modal v-model:open="recordsOpen" title="审核记录" :footer="null" width="680px">
      <a-spin :spinning="recordsLoading">
        <a-empty v-if="!records.length && !tasks.length" description="暂无审核记录" />
        <template v-else>
          <AuditTimeline v-if="records.length" :records="records" />
          <a-empty v-else description="暂无审核意见" />
          <template v-if="tasks.length">
            <a-divider orientation="left">审核任务</a-divider>
            <div v-for="task in tasks" :key="task.id" class="task-item">
              <div class="task-title">
                {{ task.node }}
                <a-tag :color="task.mode === 'SIGN' ? 'blue' : 'purple'">
                  {{ task.mode === 'SIGN' ? '会签' : '或签' }}
                </a-tag>
                <StatusTag :status="task.status" />
              </div>
              <div class="text-muted">审批人：{{ (task.approvers || []).join('、') || '-' }}</div>
              <div class="text-muted">超时时间：{{ formatTime(task.timeoutAt) }}</div>
            </div>
          </template>
        </template>
      </a-spin>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { message } from 'ant-design-vue';
import dayjs from 'dayjs';
import ProTable from '@/components/ProTable.vue';
import AuditTimeline from '@/components/AuditTimeline.vue';
import StatusTag from '@/components/StatusTag.vue';
import { fetchAuditRecords, fetchPendingAudits, passAudit, rejectAudit } from '@/api/audit';

const router = useRouter();

const loading = ref(false);
const list = ref<Array<Record<string, any>>>([]);
const total = ref(0);
const page = ref(1);
const pageSize = ref(10);
const keyword = ref('');

const auditOpen = ref(false);
const submitting = ref(false);
const actionType = ref<'pass' | 'reject'>('pass');
const comment = ref('');
const currentTask = ref<Record<string, any> | null>(null);

const recordsOpen = ref(false);
const recordsLoading = ref(false);
const records = ref<Array<Record<string, any>>>([]);
const tasks = ref<Array<Record<string, any>>>([]);

/** 表格列定义 */
const columns: Array<Record<string, unknown>> = [
  { title: '标题', key: 'title', dataIndex: ['content', 'title'], width: 260 },
  { title: '栏目', key: 'category', dataIndex: ['content', 'categoryName'], width: 140 },
  { title: '审核节点', key: 'node', dataIndex: 'node', width: 180 },
  { title: '超时时间', key: 'timeoutAt', dataIndex: 'timeoutAt', width: 190 },
  { title: '提交时间', key: 'createdAt', dataIndex: 'createdAt', width: 170 },
  { title: '操作', key: 'action', width: 280, fixed: 'right' },
];

/**
 * 加载待审核任务列表。
 */
async function load() {
  loading.value = true;
  try {
    const result = await fetchPendingAudits({ page: page.value, pageSize: pageSize.value, keyword: keyword.value });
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

/** 关键词搜索（重置到第一页） */
function handleSearch() {
  page.value = 1;
  load();
}

/**
 * 格式化时间。
 * @param value 时间字符串
 */
function formatTime(value?: string) {
  return value ? dayjs(value).format('YYYY-MM-DD HH:mm') : '-';
}

/**
 * 判断审核任务是否已超时。
 * @param value 超时时间
 */
function isOverdue(value?: string) {
  return Boolean(value) && dayjs(value).isBefore(dayjs()) ? true : false;
}

/**
 * 打开审核意见弹窗。
 * @param record 审核任务行
 * @param type 动作类型：通过 / 驳回
 */
function openAudit(record: Record<string, any>, type: 'pass' | 'reject') {
  currentTask.value = record;
  actionType.value = type;
  comment.value = '';
  auditOpen.value = true;
}

/**
 * 提交审核动作（驳回必须填写意见）。
 */
async function submitAudit() {
  const contentId = currentTask.value?.content?.id as string | undefined;
  if (!contentId) return;
  if (actionType.value === 'reject' && !comment.value.trim()) {
    message.warning('驳回时必须填写审核意见');
    return;
  }
  submitting.value = true;
  try {
    if (actionType.value === 'pass') {
      await passAudit(contentId, comment.value.trim() || undefined);
    } else {
      await rejectAudit(contentId, comment.value.trim());
    }
    message.success(actionType.value === 'pass' ? '审核已通过' : '已驳回');
    auditOpen.value = false;
    await load();
  } finally {
    submitting.value = false;
  }
}

/**
 * 打开审核记录弹窗并加载意见与任务历史。
 * @param record 审核任务行
 */
async function openRecords(record: Record<string, any>) {
  const contentId = record.content?.id as string | undefined;
  if (!contentId) return;
  recordsOpen.value = true;
  recordsLoading.value = true;
  records.value = [];
  tasks.value = [];
  try {
    const result = await fetchAuditRecords(contentId);
    records.value = result.records ?? [];
    tasks.value = result.tasks ?? [];
  } finally {
    recordsLoading.value = false;
  }
}

/**
 * 跳转内容预览页。
 * @param record 审核任务行
 */
function goPreview(record: Record<string, any>) {
  const contentId = record.content?.id as string | undefined;
  if (!contentId) {
    message.warning('内容不存在');
    return;
  }
  router.push(`/content/preview/${contentId}`);
}

onMounted(load);
</script>

<style scoped>
.link-text {
  color: #1677ff;
  cursor: pointer;
}
.node-mode-tag {
  margin-left: 6px;
}
.text-danger {
  color: #cf1322;
}
.task-item {
  padding: 8px 0;
  border-bottom: 1px dashed #f0f0f0;
}
.task-item:last-child {
  border-bottom: none;
}
.task-title {
  display: flex;
  gap: 8px;
  align-items: center;
  font-weight: 500;
  margin-bottom: 4px;
}
</style>
