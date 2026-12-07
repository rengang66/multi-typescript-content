<template>
  <div class="content-versions">
    <div class="page-card versions-header">
      <div class="header-title">版本记录</div>
      <div class="header-actions">
        <a-button size="small" :loading="loading" @click="load">刷新</a-button>
        <a-button size="small" @click="goEdit">返回编辑</a-button>
      </div>
    </div>

    <a-alert v-if="errorMsg" class="versions-alert" type="error" show-icon :message="errorMsg">
      <template #action>
        <a-button size="small" type="link" @click="load">重试</a-button>
      </template>
    </a-alert>

    <div class="page-card">
      <div class="section-title">版本列表</div>
      <a-table
        :columns="versionColumns"
        :data-source="versions"
        :loading="loading"
        :pagination="false"
        row-key="id"
        size="middle"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'version'">
            <span>v{{ record.version }}</span>
            <a-tag v-if="record.version === latestVersion" color="green" class="latest-tag">最新</a-tag>
          </template>
          <template v-else-if="column.key === 'createdAt'">
            {{ formatTime(record.createdAt) }}
          </template>
          <template v-else-if="column.key === 'action'">
            <a-button v-perm="'content:version'" type="link" size="small" @click="handleRollback(record)">
              回滚到此版本
            </a-button>
          </template>
        </template>
        <template #emptyText>
          <a-empty description="暂无版本记录" />
        </template>
      </a-table>
    </div>

    <div class="page-card compare-card">
      <div class="section-title">版本对比</div>
      <a-space wrap class="compare-actions">
        <a-select
          v-model:value="fromVersion"
          placeholder="起始版本"
          style="width: 180px"
          :options="versionOptions"
          allow-clear
        />
        <span class="text-muted">对比</span>
        <a-select
          v-model:value="toVersion"
          placeholder="目标版本"
          style="width: 180px"
          :options="versionOptions"
          allow-clear
        />
        <a-button type="primary" :loading="diffing" @click="handleDiff">开始对比</a-button>
        <a-button @click="resetDiff">清空结果</a-button>
      </a-space>

      <a-spin :spinning="diffing">
        <a-table
          :columns="diffColumns"
          :data-source="diffRows"
          :pagination="false"
          row-key="field"
          size="small"
          class="diff-table"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'field'">{{ record.field }}</template>
            <template v-else-if="column.key === 'before'">
              <pre class="diff-value">{{ formatValue(record.before) }}</pre>
            </template>
            <template v-else-if="column.key === 'after'">
              <pre class="diff-value">{{ formatValue(record.after) }}</pre>
            </template>
          </template>
          <template #emptyText>
            <a-empty :description="diffCompared ? '两个版本内容完全一致' : '请选择两个版本进行对比'" />
          </template>
        </a-table>
      </a-spin>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import dayjs from 'dayjs';
import { Modal, message } from 'ant-design-vue';
import { diffVersions, fetchVersions, rollbackVersion } from '@/api/content';

/** 差异行 */
interface DiffRow {
  field: string;
  before: unknown;
  after: unknown;
}

const route = useRoute();
const router = useRouter();

/** 当前内容 id */
const contentId = computed(() => String(route.params.id ?? ''));

const loading = ref(false);
const diffing = ref(false);
const errorMsg = ref('');
const versions = ref<Array<Record<string, any>>>([]);
const diffRows = ref<DiffRow[]>([]);
const diffCompared = ref(false);
const fromVersion = ref<number | undefined>(undefined);
const toVersion = ref<number | undefined>(undefined);

/** 版本列表列 */
const versionColumns: Array<Record<string, any>> = [
  { title: '版本号', dataIndex: 'version', key: 'version', width: 140 },
  { title: '创建人', dataIndex: 'createdBy', key: 'createdBy', width: 220 },
  { title: '创建时间', dataIndex: 'createdAt', key: 'createdAt', width: 200 },
  { title: '操作', key: 'action', width: 160 },
];

/** 差异表格列 */
const diffColumns: Array<Record<string, any>> = [
  { title: '字段', dataIndex: 'field', key: 'field', width: 180 },
  { title: '旧值', dataIndex: 'before', key: 'before' },
  { title: '新值', dataIndex: 'after', key: 'after' },
];

/** 最新版本号 */
const latestVersion = computed(() => (versions.value.length ? Number(versions.value[0].version) : 0));

/** 版本下拉选项 */
const versionOptions = computed(() =>
  versions.value.map((item) => ({
    label: `v${item.version}（${formatTime(item.createdAt)}）`,
    value: Number(item.version),
  })),
);

/**
 * 格式化时间。
 * @param value 时间字符串
 */
function formatTime(value?: string) {
  return value ? dayjs(value).format('YYYY-MM-DD HH:mm:ss') : '-';
}

/**
 * 格式化差异值展示。
 * @param value 字段值
 */
function formatValue(value: unknown): string {
  if (value === null || value === undefined) return '（空）';
  if (typeof value === 'string') {
    if (!value) return '（空字符串）';
    return value.length > 500 ? `${value.slice(0, 500)}…` : value;
  }
  if (typeof value === 'object') {
    const text = JSON.stringify(value, null, 2);
    return text.length > 500 ? `${text.slice(0, 500)}…` : text;
  }
  return String(value);
}

/** 加载版本列表 */
async function load() {
  if (!contentId.value) {
    errorMsg.value = '缺少内容 id，无法加载版本记录';
    return;
  }
  loading.value = true;
  errorMsg.value = '';
  try {
    const list = await fetchVersions(contentId.value);
    versions.value = (list ?? []) as Array<Record<string, any>>;
    if (versions.value.length >= 2) {
      if (!fromVersion.value) fromVersion.value = Number(versions.value[1].version);
      if (!toVersion.value) toVersion.value = Number(versions.value[0].version);
    }
  } catch (error) {
    errorMsg.value = (error as Error).message || '版本列表加载失败';
    versions.value = [];
  } finally {
    loading.value = false;
  }
}

/** 对比两个版本 */
async function handleDiff() {
  if (!fromVersion.value || !toVersion.value) {
    message.warning('请选择起始版本与目标版本');
    return;
  }
  if (fromVersion.value === toVersion.value) {
    message.warning('两个版本号不能相同');
    return;
  }
  diffing.value = true;
  try {
    const result = await diffVersions(contentId.value, fromVersion.value, toVersion.value);
    diffRows.value = (result?.changes ?? []) as DiffRow[];
    diffCompared.value = true;
  } catch {
    diffRows.value = [];
    diffCompared.value = false;
  } finally {
    diffing.value = false;
  }
}

/** 清空对比结果 */
function resetDiff() {
  diffRows.value = [];
  diffCompared.value = false;
}

/**
 * 回滚到指定版本。
 * @param record 版本行
 */
function handleRollback(record: Record<string, any>) {
  Modal.confirm({
    title: '回滚版本',
    content: `确认将内容回滚到 v${record.version} 吗？回滚会生成一个新的版本记录。`,
    async onOk() {
      await rollbackVersion(contentId.value, Number(record.version));
      message.success('回滚成功');
      resetDiff();
      await load();
    },
  });
}

/** 返回编辑页 */
function goEdit() {
  if (!contentId.value) {
    router.push('/content/list');
    return;
  }
  router.push(`/content/edit/${contentId.value}`);
}

onMounted(load);
</script>

<style scoped>
.versions-header {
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
  gap: 8px;
}
.versions-alert {
  margin-bottom: 16px;
}
.section-title {
  font-size: 14px;
  font-weight: 600;
  margin-bottom: 12px;
}
.compare-card {
  margin-top: 16px;
}
.compare-actions {
  margin-bottom: 12px;
}
.diff-table {
  margin-top: 8px;
}
.diff-value {
  margin: 0;
  max-height: 200px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-all;
  font-size: 12px;
  background: #fafafa;
  padding: 6px 8px;
  border-radius: 4px;
}
.latest-tag {
  margin-left: 6px;
}
</style>
