<template>
  <div class="content-list">
    <ProTable
      :columns="columns"
      :data-source="dataSource"
      :loading="loading"
      :total="total"
      :page="page"
      :page-size="pageSize"
      :selected-keys="selectedKeys"
      @page-change="handlePageChange"
      @update:selected-keys="handleSelectionChange"
    >
      <template #selection>
        <!-- 提供 selection 插槽以启用表格行选择（批量操作） -->
      </template>

      <template #toolbar>
        <a-space wrap>
          <a-button v-perm="'content:create'" type="primary" @click="goCreate">新建内容</a-button>
          <a-button v-perm="'content:import'" @click="openImport">导入</a-button>
          <a-button v-perm="'content:export'" :loading="exporting" @click="handleExport">导出</a-button>
          <a-button v-perm="'content:import'" @click="handleDownloadTemplate">下载模板</a-button>
          <a-popover title="发布模式说明" trigger="click" placement="bottomLeft">
            <template #content>
              <div class="publish-tip">
                <p>· 即时发布：提交后立即推送到所选渠道，全部成功则内容置为已发布。</p>
                <p>· 定时发布：设置发布时间，由调度任务到点推送。</p>
                <p>· 审核后发布：内容需先通过审核（已通过状态）再执行发布。</p>
              </div>
            </template>
            <a-button type="link" size="small">发布模式说明</a-button>
          </a-popover>
          <template v-if="selectedKeys.length">
            <a-button v-perm="'content:submit'" @click="handleBatch('SUBMIT', '提交审核')">
              批量提交（{{ selectedKeys.length }}）
            </a-button>
            <a-button v-perm="'content:delete'" danger @click="handleBatch('DELETE', '删除')">
              批量删除（{{ selectedKeys.length }}）
            </a-button>
          </template>
        </a-space>
      </template>

      <template #search>
        <a-space wrap>
          <a-input
            v-model:value="query.keyword"
            placeholder="标题 / 摘要关键词"
            allow-clear
            style="width: 200px"
            @press-enter="handleSearch"
          />
          <div style="width: 200px">
            <CategoryTreeSelect v-model="query.categoryId" placeholder="全部栏目" />
          </div>
          <a-select
            v-model:value="query.status"
            mode="multiple"
            placeholder="全部状态"
            allow-clear
            max-tag-count="responsive"
            style="min-width: 180px"
            :options="STATUS_OPTIONS"
          />
          <a-select
            v-model:value="query.modelId"
            placeholder="全部模型"
            allow-clear
            style="width: 180px"
            :options="modelOptions"
          />
          <a-button type="primary" @click="handleSearch">查询</a-button>
          <a-button @click="handleReset">重置</a-button>
        </a-space>
      </template>

      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'title'">
          <div class="cell-title">
            <a-tag v-if="record.topFlag" color="red">置顶</a-tag>
            <a-tag v-if="record.recommendFlag" color="blue">推荐</a-tag>
            <a class="title-link" @click="goEdit(record.id)">{{ record.title }}</a>
          </div>
        </template>
        <template v-else-if="column.key === 'status'">
          <StatusTag :status="String(record.status ?? '')" />
        </template>
        <template v-else-if="column.key === 'category'">
          {{ record.category?.name ?? '-' }}
        </template>
        <template v-else-if="column.key === 'model'">
          {{ record.model?.name ?? '-' }}
        </template>
        <template v-else-if="column.key === 'publishedAt'">
          {{ formatTime(record.publishedAt) }}
        </template>
        <template v-else-if="column.key === 'action'">
          <a-space size="small" wrap>
            <a-button v-perm="'content:update'" type="link" size="small" @click="goEdit(record.id)">编辑</a-button>
            <a-button v-perm="'content:preview'" type="link" size="small" @click="openPreview(record)">预览</a-button>
            <a-button v-perm="'content:version'" type="link" size="small" @click="goVersions(record.id)">版本</a-button>
            <a-button v-perm="'content:create'" type="link" size="small" @click="handleCopy(record)">复制</a-button>
            <a-button v-perm="'content:submit'" type="link" size="small" @click="handleSubmit(record)">提交审核</a-button>
            <a-button v-perm="'publish:execute'" type="link" size="small" @click="openPublish(record)">发布</a-button>
            <a-button
              v-if="record.status === 'PUBLISHED'"
              v-perm="'publish:offline'"
              type="link"
              size="small"
              danger
              @click="handleOffline(record)"
            >
              下线
            </a-button>
            <a-button v-perm="'content:delete'" type="link" size="small" danger @click="handleDelete(record)">
              删除
            </a-button>
          </a-space>
        </template>
      </template>
    </ProTable>

    <!-- 发布弹窗 -->
    <a-modal
      v-model:open="publishOpen"
      title="发布内容"
      :confirm-loading="publishSubmitting"
      ok-text="确认发布"
      @ok="submitPublish"
    >
      <a-form layout="vertical">
        <a-form-item label="内容标题">
          <div class="publish-content-title">{{ publishTarget?.title ?? '-' }}</div>
        </a-form-item>
        <a-form-item label="发布渠道" required>
          <a-select
            v-model:value="publishForm.channels"
            mode="multiple"
            placeholder="请选择发布渠道（可多选）"
            :options="channelOptions"
          />
        </a-form-item>
        <a-form-item label="发布模式" required>
          <a-radio-group v-model:value="publishForm.mode" button-style="solid">
            <a-radio-button value="MANUAL">即时发布</a-radio-button>
            <a-radio-button value="SCHEDULED">定时发布</a-radio-button>
          </a-radio-group>
        </a-form-item>
        <a-form-item v-if="publishForm.mode === 'SCHEDULED'" label="定时发布时间" required>
          <a-date-picker
            v-model:value="publishForm.scheduledAt"
            show-time
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="请选择发布时间"
            class="full-width"
          />
        </a-form-item>
      </a-form>
    </a-modal>

    <!-- 导入弹窗 -->
    <a-modal
      v-model:open="importOpen"
      title="导入内容"
      :confirm-loading="importSubmitting"
      ok-text="开始导入"
      @ok="submitImport"
    >
      <a-tabs v-model:activeKey="importTab">
        <a-tab-pane key="excel" tab="Excel 批量导入">
          <a-form layout="vertical">
            <a-form-item label="内容模型" required>
              <a-select v-model:value="importForm.modelId" placeholder="请选择内容模型" :options="modelOptions" />
            </a-form-item>
            <a-form-item label="目标栏目" required>
              <CategoryTreeSelect v-model="importForm.categoryId" placeholder="请选择目标栏目" />
            </a-form-item>
            <a-form-item label="Excel 文件" required>
              <a-upload
                accept=".xlsx,.xls"
                :max-count="1"
                :file-list="excelFileList"
                :before-upload="handleExcelBeforeUpload"
                @remove="clearExcelFile"
              >
                <a-button>选择文件</a-button>
              </a-upload>
              <div class="form-tip">仅支持 .xlsx / .xls，按模板列填写；逐行校验，错误行会汇总返回。</div>
            </a-form-item>
          </a-form>
        </a-tab-pane>
        <a-tab-pane key="word" tab="Word 导入">
          <a-form layout="vertical">
            <a-form-item label="目标栏目" required>
              <CategoryTreeSelect v-model="importForm.categoryId" placeholder="请选择目标栏目" />
            </a-form-item>
            <a-form-item label="Word 文件" required>
              <a-upload
                accept=".doc,.docx"
                :max-count="1"
                :file-list="wordFileList"
                :before-upload="handleWordBeforeUpload"
                @remove="clearWordFile"
              >
                <a-button>选择文件</a-button>
              </a-upload>
              <div class="form-tip">仅支持 .doc / .docx，正文将转换为富文本并创建为草稿。</div>
            </a-form-item>
          </a-form>
        </a-tab-pane>
      </a-tabs>

      <a-alert
        v-if="importErrors.length"
        type="warning"
        show-icon
        message="部分数据导入失败"
        class="import-errors"
      >
        <template #description>
          <div v-for="(item, index) in importErrors" :key="index" class="import-error-item">
            第 {{ item.row ?? '-' }} 行：{{ item.message }}
          </div>
        </template>
      </a-alert>
    </a-modal>

    <!-- 预览弹窗 -->
    <a-modal v-model:open="previewOpen" title="内容预览" :footer="null" width="900px">
      <a-spin :spinning="previewLoading">
        <PreviewFrame
          v-if="previewData"
          :title="String(previewData?.title ?? '')"
          :body="String(previewData?.body ?? '')"
          :body-format="String(previewData?.bodyFormat ?? 'HTML')"
        />
        <a-empty v-else description="暂无预览数据" />
      </a-spin>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import dayjs from 'dayjs';
import { Modal, message } from 'ant-design-vue';
import ProTable from '@/components/ProTable.vue';
import StatusTag from '@/components/StatusTag.vue';
import CategoryTreeSelect from '@/components/CategoryTreeSelect.vue';
import PreviewFrame from '@/components/PreviewFrame.vue';
import {
  batchContents,
  copyContent,
  deleteContent,
  downloadImportTemplate,
  exportContents,
  fetchContent,
  fetchContents,
  fetchModels,
  fetchPreview,
  importContents,
  importWord,
  submitContent,
} from '@/api/content';
import { fetchChannels, offlineContent, publishContent } from '@/api/publish';

/** 内容状态筛选项 */
const STATUS_OPTIONS = [
  { label: '草稿', value: 'DRAFT' },
  { label: '待提交', value: 'PENDING' },
  { label: '审核中', value: 'AUDITING' },
  { label: '已驳回', value: 'REJECTED' },
  { label: '已通过', value: 'APPROVED' },
  { label: '已发布', value: 'PUBLISHED' },
  { label: '已下线', value: 'OFFLINE' },
  { label: '已归档', value: 'ARCHIVED' },
];

const router = useRouter();
const loading = ref(false);
const exporting = ref(false);
const dataSource = ref<Array<Record<string, any>>>([]);
const total = ref(0);
const page = ref(1);
const pageSize = ref(10);
const selectedKeys = ref<string[]>([]);
const models = ref<Array<Record<string, any>>>([]);
const channels = ref<Array<Record<string, any>>>([]);

/** 查询条件 */
const query = reactive({
  keyword: '',
  categoryId: '',
  status: [] as string[],
  modelId: '',
});

/** 列表列定义 */
const columns: Array<Record<string, any>> = [
  { title: '标题', dataIndex: 'title', key: 'title', width: 280, ellipsis: true },
  { title: '状态', dataIndex: 'status', key: 'status', width: 100 },
  { title: '栏目', dataIndex: 'category', key: 'category', width: 140 },
  { title: '模型', dataIndex: 'model', key: 'model', width: 130 },
  { title: '作者', dataIndex: 'author', key: 'author', width: 110 },
  { title: '权重', dataIndex: 'weight', key: 'weight', width: 80, align: 'center' },
  { title: '发布时间', dataIndex: 'publishedAt', key: 'publishedAt', width: 170 },
  { title: '操作', key: 'action', width: 380, fixed: 'right' },
];

/** 模型下拉选项 */
const modelOptions = computed(() =>
  models.value.map((item) => ({ label: String(item.name ?? item.code ?? item.id), value: String(item.id) })),
);

/** 渠道下拉选项（停用渠道置灰） */
const channelOptions = computed(() =>
  channels.value.map((item) => ({
    label: String(item.name ?? item.code ?? item.id),
    value: String(item.code ?? item.id),
    disabled: item.enabled === false,
  })),
);

/**
 * 格式化时间。
 * @param value 时间字符串
 */
function formatTime(value?: string) {
  return value ? dayjs(value).format('YYYY-MM-DD HH:mm') : '-';
}

/**
 * 组装查询参数，过滤空值。
 */
function buildParams(): Record<string, unknown> {
  const params: Record<string, unknown> = {};
  if (query.keyword.trim()) params.keyword = query.keyword.trim();
  if (query.categoryId) params.categoryId = query.categoryId;
  if (query.modelId) params.modelId = query.modelId;
  if (query.status.length) params.status = query.status.join(',');
  return params;
}

/** 加载内容列表 */
async function load() {
  loading.value = true;
  try {
    const result = await fetchContents({ ...buildParams(), page: page.value, pageSize: pageSize.value });
    dataSource.value = result.list ?? [];
    total.value = result.total ?? 0;
  } catch {
    dataSource.value = [];
    total.value = 0;
  } finally {
    loading.value = false;
  }
}

/** 加载模型与渠道下拉数据 */
async function loadOptions() {
  try {
    const [modelList, channelList] = await Promise.all([fetchModels(), fetchChannels()]);
    models.value = modelList ?? [];
    channels.value = channelList ?? [];
  } catch {
    models.value = [];
    channels.value = [];
  }
}

/** 执行查询（重置到第一页） */
function handleSearch() {
  page.value = 1;
  load();
}

/** 重置查询条件 */
function handleReset() {
  query.keyword = '';
  query.categoryId = '';
  query.status = [];
  query.modelId = '';
  page.value = 1;
  load();
}

/**
 * 分页变化。
 * @param current 当前页
 * @param size 每页条数
 */
function handlePageChange(current: number, size: number) {
  page.value = current;
  pageSize.value = size;
  load();
}

/**
 * 勾选变化。
 * @param keys 选中的内容 id
 */
function handleSelectionChange(keys: string[]) {
  selectedKeys.value = keys;
}

/** 跳转新建页 */
function goCreate() {
  router.push('/content/edit');
}

/**
 * 跳转编辑页。
 * @param id 内容 id
 */
function goEdit(id: string) {
  router.push(`/content/edit/${id}`);
}

/**
 * 跳转版本页。
 * @param id 内容 id
 */
function goVersions(id: string) {
  router.push(`/content/versions/${id}`);
}

/**
 * 复制内容为草稿。
 * @param record 内容行
 */
function handleCopy(record: Record<string, any>) {
  Modal.confirm({
    title: '复制内容',
    content: `确认复制「${record.title}」为新草稿吗？`,
    async onOk() {
      await copyContent(String(record.id));
      message.success('复制成功');
      await load();
    },
  });
}

/**
 * 提交审核。
 * @param record 内容行
 */
function handleSubmit(record: Record<string, any>) {
  Modal.confirm({
    title: '提交审核',
    content: `确认提交「${record.title}」进入审核流程吗？`,
    async onOk() {
      await submitContent(String(record.id));
      message.success('已提交审核');
      await load();
    },
  });
}

/**
 * 删除单条内容。
 * @param record 内容行
 */
function handleDelete(record: Record<string, any>) {
  Modal.confirm({
    title: '删除内容',
    content: `确认删除「${record.title}」吗？删除后不可恢复。`,
    okType: 'danger',
    async onOk() {
      await deleteContent(String(record.id));
      message.success('删除成功');
      selectedKeys.value = selectedKeys.value.filter((key) => key !== record.id);
      await load();
    },
  });
}

/**
 * 下线已发布内容。
 * @param record 内容行
 */
function handleOffline(record: Record<string, any>) {
  Modal.confirm({
    title: '下线内容',
    content: `确认下线「${record.title}」吗？`,
    async onOk() {
      await offlineContent(String(record.id));
      message.success('已下线');
      await load();
    },
  });
}

/* ---------------- 批量操作 ---------------- */

/**
 * 批量操作（删除 / 提交审核）。
 * @param action 动作标识
 * @param label 动作名称
 */
function handleBatch(action: string, label: string) {
  if (!selectedKeys.value.length) {
    message.warning('请先勾选内容');
    return;
  }
  Modal.confirm({
    title: `批量${label}`,
    content: `确认${label}选中的 ${selectedKeys.value.length} 条内容吗？`,
    async onOk() {
      const result = await batchContents(action, selectedKeys.value);
      const failed = result?.failed ?? [];
      if (failed.length) {
        message.warning(`${label}完成：成功 ${result?.success?.length ?? 0} 条，失败 ${failed.length} 条`);
      } else {
        message.success(`${label}成功`);
      }
      selectedKeys.value = [];
      await load();
    },
  });
}

/* ---------------- 发布 ---------------- */

const publishOpen = ref(false);
const publishSubmitting = ref(false);
const publishTarget = ref<Record<string, any> | null>(null);
const publishForm = reactive({ channels: [] as string[], mode: 'MANUAL', scheduledAt: '' });

/**
 * 打开发布弹窗。
 * @param record 内容行
 */
function openPublish(record: Record<string, any>) {
  publishTarget.value = record;
  publishForm.channels = channels.value.filter((item) => item.enabled !== false).map((item) => String(item.code));
  publishForm.mode = 'MANUAL';
  publishForm.scheduledAt = '';
  publishOpen.value = true;
}

/** 提交发布 */
async function submitPublish() {
  if (!publishTarget.value) return;
  if (!publishForm.channels.length) {
    message.warning('请选择发布渠道');
    return;
  }
  if (publishForm.mode === 'SCHEDULED' && !publishForm.scheduledAt) {
    message.warning('请选择定时发布时间');
    return;
  }
  publishSubmitting.value = true;
  try {
    await publishContent({
      contentId: publishTarget.value.id,
      channels: publishForm.channels,
      mode: publishForm.mode,
      ...(publishForm.mode === 'SCHEDULED'
        ? { scheduledAt: dayjs(publishForm.scheduledAt).toISOString() }
        : {}),
    });
    message.success(publishForm.mode === 'SCHEDULED' ? '已加入定时发布队列' : '发布成功');
    publishOpen.value = false;
    await load();
  } finally {
    publishSubmitting.value = false;
  }
}

/* ---------------- 导入导出 ---------------- */

const importOpen = ref(false);
const importSubmitting = ref(false);
const importTab = ref<'excel' | 'word'>('excel');
const importErrors = ref<Array<{ row?: number; message: string }>>([]);
const importForm = reactive({ modelId: '', categoryId: '' });
const excelFile = ref<File | null>(null);
const wordFile = ref<File | null>(null);
const excelFileList = ref<Array<Record<string, any>>>([]);
const wordFileList = ref<Array<Record<string, any>>>([]);

/** 打开导入弹窗 */
function openImport() {
  importTab.value = 'excel';
  importForm.modelId = '';
  importForm.categoryId = '';
  importErrors.value = [];
  clearExcelFile();
  clearWordFile();
  importOpen.value = true;
}

/**
 * 选择 Excel 文件（阻止自动上传，仅暂存）。
 * @param file 待上传文件
 */
function handleExcelBeforeUpload(file: File) {
  excelFile.value = file;
  excelFileList.value = [{ uid: file.name, name: file.name, status: 'done' }];
  return false;
}

/**
 * 选择 Word 文件（阻止自动上传，仅暂存）。
 * @param file 待上传文件
 */
function handleWordBeforeUpload(file: File) {
  wordFile.value = file;
  wordFileList.value = [{ uid: file.name, name: file.name, status: 'done' }];
  return false;
}

/** 清空 Excel 文件 */
function clearExcelFile() {
  excelFile.value = null;
  excelFileList.value = [];
}

/** 清空 Word 文件 */
function clearWordFile() {
  wordFile.value = null;
  wordFileList.value = [];
}

/** 提交导入 */
async function submitImport() {
  importErrors.value = [];
  if (!importForm.categoryId) {
    message.warning('请选择目标栏目');
    return;
  }
  importSubmitting.value = true;
  try {
    if (importTab.value === 'excel') {
      if (!importForm.modelId) {
        message.warning('请选择内容模型');
        return;
      }
      if (!excelFile.value) {
        message.warning('请选择 Excel 文件');
        return;
      }
      const result = (await importContents(excelFile.value, importForm.modelId, importForm.categoryId)) as Record<
        string,
        any
      >;
      importErrors.value = Array.isArray(result?.errors) ? result.errors : [];
      message.success(`导入完成：成功 ${result?.successCount ?? 0} 条，失败 ${result?.failedCount ?? 0} 条`);
    } else {
      if (!wordFile.value) {
        message.warning('请选择 Word 文件');
        return;
      }
      await importWord(wordFile.value, importForm.categoryId);
      message.success('Word 导入成功，已创建为草稿');
    }
    importOpen.value = false;
    page.value = 1;
    await load();
  } finally {
    importSubmitting.value = false;
  }
}

/** 导出当前查询条件的内容 */
async function handleExport() {
  exporting.value = true;
  try {
    await exportContents(buildParams());
    message.success('导出已开始，请稍候');
  } finally {
    exporting.value = false;
  }
}

/** 下载导入模板（需先选择模型） */
async function handleDownloadTemplate() {
  const modelId = query.modelId || importForm.modelId;
  if (!modelId) {
    message.warning('请先在查询条件中选择内容模型，再下载对应模板');
    return;
  }
  await downloadImportTemplate(modelId);
}

/* ---------------- 预览 ---------------- */

const previewOpen = ref(false);
const previewLoading = ref(false);
const previewData = ref<Record<string, any> | null>(null);

/**
 * 打开预览弹窗并加载预览数据。
 * @param record 内容行
 */
async function openPreview(record: Record<string, any>) {
  previewOpen.value = true;
  previewLoading.value = true;
  previewData.value = null;
  try {
    const [detail, preview] = await Promise.all([
      fetchContent(String(record.id)).catch(() => null),
      fetchPreview(String(record.id), 'pc'),
    ]);
    previewData.value = {
      title: preview?.title ?? detail?.title ?? record.title,
      body: preview?.body ?? detail?.body ?? '',
      bodyFormat: preview?.bodyFormat ?? detail?.bodyFormat ?? 'HTML',
    };
  } catch {
    previewData.value = null;
  } finally {
    previewLoading.value = false;
  }
}

onMounted(async () => {
  await loadOptions();
  await load();
});
</script>

<style scoped>
.cell-title {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.title-link {
  color: #1677ff;
}
.publish-tip {
  max-width: 320px;
  font-size: 12px;
  color: rgba(0, 0, 0, 0.65);
}
.publish-tip p {
  margin: 4px 0;
}
.publish-content-title {
  font-weight: 500;
}
.import-errors {
  margin-top: 8px;
}
.import-error-item {
  font-size: 12px;
}
</style>
