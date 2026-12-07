<template>
  <div class="page-container">
    <a-card :bordered="false" class="page-card">
      <a-tabs v-model:active-key="activeTab" @change="handleTabChange">
        <!-- 评论列表 -->
        <a-tab-pane key="list" tab="评论列表">
          <ProTable
            :columns="commentColumns"
            :data-source="comments"
            :loading="loading"
            :total="total"
            :page="query.page"
            :page-size="query.pageSize"
            @page-change="handlePageChange"
          >
            <template #search>
              <a-space wrap>
                <a-select
                  v-model:value="query.status"
                  placeholder="全部状态"
                  allow-clear
                  class="comment-filter"
                  :options="commentStatusOptions"
                  @change="handleSearch"
                />
                <a-input-search
                  v-model:value="query.keyword"
                  placeholder="搜索内容或昵称"
                  allow-clear
                  class="comment-search"
                  @search="handleSearch"
                />
              </a-space>
            </template>
            <template #bodyCell="{ column, record }">
              <template v-if="column.dataIndex === 'body'">
                <a-tooltip :title="record.body">
                  <span>{{ record.body }}</span>
                </a-tooltip>
              </template>
              <template v-else-if="column.dataIndex === 'status'">
                <a-tag :color="commentStatusMeta(record.status).color">{{ commentStatusMeta(record.status).label }}</a-tag>
              </template>
              <template v-else-if="column.dataIndex === 'reportCount'">
                <a-badge
                  :count="record.reportCount ?? 0"
                  :number-style="{ backgroundColor: '#ff4d4f' }"
                  show-zero
                />
              </template>
              <template v-else-if="column.dataIndex === 'createdAt'">
                {{ formatTime(record.createdAt) }}
              </template>
              <template v-else-if="column.dataIndex === 'action'">
                <a-space wrap>
                  <a
                    v-perm="'comment:manage'"
                    :class="{ 'link-disabled': record.status === 'APPROVED' }"
                    @click="updateStatus(record, 'APPROVED')"
                  >通过</a>
                  <a
                    v-perm="'comment:manage'"
                    :class="{ 'link-disabled': record.status === 'REJECTED' }"
                    @click="updateStatus(record, 'REJECTED')"
                  >驳回</a>
                  <a
                    v-perm="'comment:manage'"
                    :class="{ 'link-disabled': record.status === 'BLOCKED' }"
                    @click="updateStatus(record, 'BLOCKED')"
                  >屏蔽</a>
                  <a v-perm="'comment:manage'" @click="openReply(record)">回复</a>
                  <a v-perm="'comment:manage'" class="danger-link" @click="handleDelete(record)">删除</a>
                </a-space>
              </template>
            </template>
          </ProTable>
        </a-tab-pane>

        <!-- 举报处理 -->
        <a-tab-pane key="report" tab="举报处理">
          <ProTable
            :columns="reportColumns"
            :data-source="reports"
            :loading="reportLoading"
            :total="reportTotal"
            :page="reportQuery.page"
            :page-size="reportQuery.pageSize"
            @page-change="handleReportPageChange"
          >
            <template #search>
              <a-space wrap>
                <a-select
                  v-model:value="reportQuery.status"
                  placeholder="全部举报状态"
                  allow-clear
                  class="comment-filter"
                  :options="reportStatusOptions"
                  @change="handleReportSearch"
                />
              </a-space>
            </template>
            <template #bodyCell="{ column, record }">
              <template v-if="column.dataIndex === 'commentBody'">
                <a-tooltip :title="record.comment?.body">
                  <span>{{ record.comment?.body ?? '-' }}</span>
                </a-tooltip>
              </template>
              <template v-else-if="column.dataIndex === 'nickname'">
                {{ record.comment?.nickname ?? '-' }}
              </template>
              <template v-else-if="column.dataIndex === 'reason'">
                {{ record.reason || '未填写' }}
              </template>
              <template v-else-if="column.dataIndex === 'status'">
                <a-tag :color="reportStatusMeta(record.status).color">{{ reportStatusMeta(record.status).label }}</a-tag>
              </template>
              <template v-else-if="column.dataIndex === 'createdAt'">
                {{ formatTime(record.createdAt) }}
              </template>
              <template v-else-if="column.dataIndex === 'action'">
                <a-space>
                  <a
                    v-perm="'comment:manage'"
                    :class="{ 'link-disabled': record.status === 'HANDLED' }"
                    @click="handleReport(record, 'HANDLED')"
                  >标记已处理</a>
                  <a
                    v-perm="'comment:manage'"
                    :class="{ 'link-disabled': record.status === 'IGNORED' }"
                    @click="handleReport(record, 'IGNORED')"
                  >忽略</a>
                </a-space>
              </template>
            </template>
          </ProTable>
        </a-tab-pane>
      </a-tabs>
    </a-card>

    <!-- 回复评论 -->
    <a-modal v-model:open="replyOpen" title="回复评论" :confirm-loading="replying" destroy-on-close @ok="submitReply">
      <div class="reply-quote">
        <span class="text-muted">{{ currentComment?.nickname }}</span>
        <div>{{ currentComment?.body }}</div>
      </div>
      <a-form ref="replyFormRef" :model="replyForm" :rules="replyRules" layout="vertical">
        <a-form-item label="回复内容" name="body">
          <a-textarea
            v-model:value="replyForm.body"
            :rows="4"
            :maxlength="2000"
            show-count
            placeholder="请输入回复内容"
          />
        </a-form-item>
      </a-form>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import type { FormInstance } from 'ant-design-vue';
import { message, Modal } from 'ant-design-vue';
import dayjs from 'dayjs';
import ProTable from '@/components/ProTable.vue';
import {
  deleteComment,
  fetchCommentReports,
  fetchComments,
  handleCommentReport,
  replyComment,
  updateCommentStatus,
} from '@/api/comment';

/** 评论记录 */
interface CommentRecord {
  id: string;
  contentTitle?: string;
  nickname?: string;
  body?: string;
  status?: string;
  reportCount?: number;
  createdAt?: string;
  [key: string]: any;
}

/** 评论状态展示映射 */
const COMMENT_STATUS_MAP: Record<string, { label: string; color: string }> = {
  PENDING: { label: '待审核', color: 'orange' },
  APPROVED: { label: '已通过', color: 'green' },
  REJECTED: { label: '已驳回', color: 'red' },
  BLOCKED: { label: '已屏蔽', color: 'default' },
};

/** 举报状态展示映射 */
const REPORT_STATUS_MAP: Record<string, { label: string; color: string }> = {
  PENDING: { label: '待处理', color: 'orange' },
  HANDLED: { label: '已处理', color: 'green' },
  IGNORED: { label: '已忽略', color: 'default' },
};

/** 评论状态筛选选项 */
const commentStatusOptions = Object.entries(COMMENT_STATUS_MAP).map(([value, meta]) => ({ value, label: meta.label }));

/** 举报状态筛选选项 */
const reportStatusOptions = Object.entries(REPORT_STATUS_MAP).map(([value, meta]) => ({ value, label: meta.label }));

/** 评论表格列 */
const commentColumns: Array<Record<string, any>> = [
  { title: '所属内容', dataIndex: 'contentTitle', key: 'contentTitle', width: 200, ellipsis: true },
  { title: '昵称', dataIndex: 'nickname', key: 'nickname', width: 130 },
  { title: '评论内容', dataIndex: 'body', key: 'body', width: 320, ellipsis: true },
  { title: '状态', dataIndex: 'status', key: 'status', width: 100 },
  { title: '举报数', dataIndex: 'reportCount', key: 'reportCount', width: 100 },
  { title: '评论时间', dataIndex: 'createdAt', key: 'createdAt', width: 180 },
  { title: '操作', dataIndex: 'action', key: 'action', width: 280, fixed: 'right' },
];

/** 举报表格列 */
const reportColumns: Array<Record<string, any>> = [
  { title: '被举报评论', dataIndex: 'commentBody', key: 'commentBody', width: 320, ellipsis: true },
  { title: '评论人', dataIndex: 'nickname', key: 'nickname', width: 130 },
  { title: '举报原因', dataIndex: 'reason', key: 'reason', width: 220, ellipsis: true },
  { title: '状态', dataIndex: 'status', key: 'status', width: 100 },
  { title: '举报时间', dataIndex: 'createdAt', key: 'createdAt', width: 180 },
  { title: '操作', dataIndex: 'action', key: 'action', width: 200, fixed: 'right' },
];

const activeTab = ref<'list' | 'report'>('list');

const query = reactive<{ page: number; pageSize: number; status?: string; keyword?: string }>({
  page: 1,
  pageSize: 10,
  status: undefined,
  keyword: undefined,
});
const comments = ref<CommentRecord[]>([]);
const total = ref(0);
const loading = ref(false);

const reportQuery = reactive<{ page: number; pageSize: number; status?: string }>({
  page: 1,
  pageSize: 10,
  status: undefined,
});
const reports = ref<Array<Record<string, any>>>([]);
const reportTotal = ref(0);
const reportLoading = ref(false);

const replyOpen = ref(false);
const replying = ref(false);
const replyFormRef = ref<FormInstance>();
const replyForm = reactive<{ body: string }>({ body: '' });
const currentComment = ref<CommentRecord | null>(null);
const replyTargetId = ref('');

/** 回复表单校验规则 */
const replyRules: Record<string, any> = {
  body: [{ required: true, message: '请输入回复内容', trigger: 'blur' }],
};

/**
 * 时间格式化。
 * @param value 时间值
 */
function formatTime(value?: string): string {
  return value ? dayjs(value).format('YYYY-MM-DD HH:mm') : '-';
}

/**
 * 评论状态展示信息。
 * @param status 状态值
 */
function commentStatusMeta(status?: string) {
  return COMMENT_STATUS_MAP[status ?? ''] ?? { label: status ?? '-', color: 'default' };
}

/**
 * 举报状态展示信息。
 * @param status 状态值
 */
function reportStatusMeta(status?: string) {
  return REPORT_STATUS_MAP[status ?? ''] ?? { label: status ?? '-', color: 'default' };
}

/** 加载评论列表 */
async function loadComments() {
  loading.value = true;
  try {
    const result = await fetchComments({
      page: query.page,
      pageSize: query.pageSize,
      status: query.status || undefined,
      keyword: query.keyword?.trim() || undefined,
    });
    comments.value = (result?.list ?? []) as CommentRecord[];
    total.value = Number(result?.total ?? 0);
  } catch {
    comments.value = [];
    total.value = 0;
  } finally {
    loading.value = false;
  }
}

/** 加载举报列表 */
async function loadReports() {
  reportLoading.value = true;
  try {
    const result = await fetchCommentReports({
      page: reportQuery.page,
      pageSize: reportQuery.pageSize,
      status: reportQuery.status || undefined,
    });
    reports.value = (result?.list ?? []) as Array<Record<string, any>>;
    reportTotal.value = Number(result?.total ?? 0);
  } catch {
    reports.value = [];
    reportTotal.value = 0;
  } finally {
    reportLoading.value = false;
  }
}

/**
 * Tab 切换时按需加载数据。
 * @param key 当前 Tab
 */
function handleTabChange(key: string | number) {
  if (key === 'list') loadComments();
  else loadReports();
}

/** 评论筛选查询 */
function handleSearch() {
  query.page = 1;
  loadComments();
}

/**
 * 评论分页变化。
 * @param page 当前页
 * @param pageSize 每页条数
 */
function handlePageChange(page: number, pageSize: number) {
  query.page = page;
  query.pageSize = pageSize;
  loadComments();
}

/** 举报筛选查询 */
function handleReportSearch() {
  reportQuery.page = 1;
  loadReports();
}

/**
 * 举报分页变化。
 * @param page 当前页
 * @param pageSize 每页条数
 */
function handleReportPageChange(page: number, pageSize: number) {
  reportQuery.page = page;
  reportQuery.pageSize = pageSize;
  loadReports();
}

/**
 * 更新评论状态（通过/驳回/屏蔽）。
 * @param record 评论记录
 * @param status 目标状态
 */
async function updateStatus(record: CommentRecord, status: string) {
  if (record.status === status) {
    message.info('该评论已处于目标状态');
    return;
  }
  await updateCommentStatus(record.id, status);
  message.success('操作成功');
  await loadComments();
}

/** 打开回复弹窗 */
function openReply(record: CommentRecord) {
  currentComment.value = record;
  replyTargetId.value = record.id;
  replyForm.body = '';
  replyOpen.value = true;
}

/** 提交回复 */
async function submitReply() {
  try {
    await replyFormRef.value?.validate();
  } catch {
    return;
  }
  replying.value = true;
  try {
    await replyComment(replyTargetId.value, replyForm.body.trim());
    message.success('回复成功');
    replyOpen.value = false;
    await loadComments();
  } finally {
    replying.value = false;
  }
}

/**
 * 删除评论（后端软删，状态置为已驳回）。
 * @param record 评论记录
 */
function handleDelete(record: CommentRecord) {
  Modal.confirm({
    title: '确认删除该评论？',
    content: '删除后该评论将不再展示。',
    okText: '删除',
    okType: 'danger',
    cancelText: '取消',
    onOk: async () => {
      await deleteComment(record.id);
      message.success('删除成功');
      await loadComments();
    },
  });
}

/**
 * 处理举报记录。
 * @param record 举报记录
 * @param status 处理结果（HANDLED / IGNORED）
 */
async function handleReport(record: Record<string, any>, status: string) {
  if (record.status === status) {
    message.info('该举报已处理过');
    return;
  }
  await handleCommentReport(record.id, status);
  message.success(status === 'HANDLED' ? '已标记为处理完成' : '已忽略该举报');
  await loadReports();
}

onMounted(loadComments);
</script>

<style scoped>
.comment-filter {
  width: 140px;
}
.comment-search {
  width: 220px;
}
.danger-link {
  color: #cf1322;
}
.link-disabled {
  color: rgba(0, 0, 0, 0.25);
  cursor: not-allowed;
}
.reply-quote {
  padding: 8px 12px;
  margin-bottom: 12px;
  background: #fafafa;
  border-left: 3px solid #1677ff;
  border-radius: 4px;
  font-size: 13px;
}
</style>
