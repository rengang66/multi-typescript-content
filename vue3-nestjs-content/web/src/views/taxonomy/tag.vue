<template>
  <div class="page-container">
    <a-row :gutter="[12, 12]">
      <!-- 标签列表 -->
      <a-col :xs="24" :lg="16">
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
                <a-button v-perm="'tag:manage'" type="primary" @click="openCreate">
                  <PlusOutlined />
                  新增标签
                </a-button>
                <a-button v-perm="'tag:manage'" @click="openMerge">
                  <MergeCellsOutlined />
                  合并标签
                </a-button>
              </a-space>
            </template>
            <template #search>
              <a-input-search
                v-model:value="query.keyword"
                placeholder="搜索标签名称"
                allow-clear
                class="tag-search"
                @search="handleSearch"
              />
            </template>
            <template #bodyCell="{ column, record }">
              <template v-if="column.dataIndex === 'name'">
                <a-tag color="blue">{{ record.name }}</a-tag>
              </template>
              <template v-else-if="column.dataIndex === 'contentCount'">
                <a-badge :count="record.contentCount ?? 0" :number-style="{ backgroundColor: '#1677ff' }" show-zero />
              </template>
              <template v-else-if="column.dataIndex === 'createdAt'">
                {{ formatTime(record.createdAt) }}
              </template>
              <template v-else-if="column.dataIndex === 'action'">
                <a-space>
                  <a v-perm="'tag:manage'" @click="openEdit(record)">编辑</a>
                  <a v-perm="'tag:manage'" class="danger-link" @click="handleDelete(record)">删除</a>
                </a-space>
              </template>
            </template>
          </ProTable>
        </a-card>
      </a-col>

      <!-- 使用统计 Top 10 -->
      <a-col :xs="24" :lg="8">
        <a-card title="标签使用 Top 10" size="small" :bordered="false">
          <a-spin :spinning="statsLoading">
            <a-empty v-if="!topTags.length" description="暂无标签使用数据" />
            <div v-else class="tag-stats">
              <div v-for="(item, index) in topTags" :key="item.id" class="tag-stats-row">
                <span class="tag-stats-rank" :class="{ 'rank-top': index < 3 }">{{ index + 1 }}</span>
                <span class="tag-stats-name" :title="item.name">{{ item.name }}</span>
                <a-progress
                  class="tag-stats-progress"
                  :percent="percentOf(item.count)"
                  :show-info="false"
                  size="small"
                  :stroke-color="index < 3 ? '#1677ff' : '#91caff'"
                />
                <span class="tag-stats-count">{{ item.count }}</span>
              </div>
            </div>
          </a-spin>
        </a-card>
      </a-col>
    </a-row>

    <!-- 新增/编辑标签 -->
    <a-modal
      v-model:open="formOpen"
      :title="form.id ? '编辑标签' : '新增标签'"
      :confirm-loading="saving"
      destroy-on-close
      @ok="submitForm"
    >
      <a-form ref="formRef" :model="form" :rules="rules" layout="vertical">
        <a-form-item label="标签名称" name="name">
          <a-input v-model:value="form.name" :maxlength="50" placeholder="请输入标签名称" />
        </a-form-item>
      </a-form>
    </a-modal>

    <!-- 合并标签 -->
    <a-modal
      v-model:open="mergeOpen"
      title="合并标签"
      :confirm-loading="merging"
      destroy-on-close
      @ok="submitMerge"
    >
      <a-alert
        type="info"
        show-icon
        message="合并后，源标签的内容关联会迁移到目标标签，源标签将被删除。"
        class="merge-tip"
      />
      <a-form ref="mergeFormRef" :model="mergeForm" :rules="mergeRules" layout="vertical">
        <a-form-item label="源标签（可多选）" name="sourceTagIds">
          <a-select
            v-model:value="mergeForm.sourceTagIds"
            mode="multiple"
            placeholder="选择需要合并掉的标签"
            option-filter-prop="label"
            :options="tagOptions"
          />
        </a-form-item>
        <a-form-item label="目标标签" name="targetTagId">
          <a-select
            v-model:value="mergeForm.targetTagId"
            placeholder="选择保留的标签"
            option-filter-prop="label"
            show-search
            allow-clear
            :options="tagOptions"
          />
        </a-form-item>
      </a-form>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import type { FormInstance } from 'ant-design-vue';
import { message, Modal } from 'ant-design-vue';
import { MergeCellsOutlined, PlusOutlined } from '@ant-design/icons-vue';
import dayjs from 'dayjs';
import ProTable from '@/components/ProTable.vue';
import { createTag, deleteTag, fetchTagStats, fetchTags, mergeTags, updateTag } from '@/api/taxonomy';

/** 标签记录 */
interface TagRecord {
  id: string;
  name: string;
  contentCount?: number;
  createdAt?: string;
  [key: string]: any;
}

/** 表格列定义 */
const columns: Array<Record<string, any>> = [
  { title: '标签名称', dataIndex: 'name', key: 'name', width: 220 },
  { title: '使用次数', dataIndex: 'contentCount', key: 'contentCount', width: 120 },
  { title: '创建时间', dataIndex: 'createdAt', key: 'createdAt', width: 180 },
  { title: '操作', dataIndex: 'action', key: 'action', width: 120, fixed: 'right' },
];

const query = reactive<{ page: number; pageSize: number; keyword?: string }>({ page: 1, pageSize: 10, keyword: undefined });
const list = ref<TagRecord[]>([]);
const total = ref(0);
const loading = ref(false);

const statsLoading = ref(false);
const tagStats = ref<Array<{ id: string; name: string; count: number }>>([]);

const formOpen = ref(false);
const saving = ref(false);
const formRef = ref<FormInstance>();
const form = reactive<{ id: string; name: string }>({ id: '', name: '' });

/** 标签表单校验规则 */
const rules: Record<string, any> = {
  name: [{ required: true, message: '请输入标签名称', trigger: 'blur' }],
};

const mergeOpen = ref(false);
const merging = ref(false);
const mergeFormRef = ref<FormInstance>();
const mergeForm = reactive<{ sourceTagIds: string[]; targetTagId?: string }>({ sourceTagIds: [], targetTagId: undefined });

/** 合并表单校验规则 */
const mergeRules: Record<string, any> = {
  sourceTagIds: [{ required: true, type: 'array', min: 1, message: '请至少选择一个源标签', trigger: 'change' }],
  targetTagId: [{ required: true, message: '请选择目标标签', trigger: 'change' }],
};

/** 合并弹窗可选标签（全量前 200 条） */
const tagOptions = ref<Array<{ value: string; label: string }>>([]);

/** 使用统计前 10 条 */
const topTags = computed(() => [...tagStats.value].sort((left, right) => right.count - left.count).slice(0, 10));

/** 使用次数对应的进度百分比 */
const maxCount = computed(() => Math.max(...topTags.value.map((item) => item.count), 1));

/**
 * 时间格式化。
 * @param value 时间值
 */
function formatTime(value?: string): string {
  return value ? dayjs(value).format('YYYY-MM-DD HH:mm') : '-';
}

/**
 * 计算进度条百分比。
 * @param count 使用次数
 */
function percentOf(count: number): number {
  return Math.round((Number(count) / maxCount.value) * 100);
}

/** 加载标签列表 */
async function loadList() {
  loading.value = true;
  try {
    const result = await fetchTags({
      page: query.page,
      pageSize: query.pageSize,
      keyword: query.keyword?.trim() || undefined,
    });
    list.value = (result?.list ?? []) as TagRecord[];
    total.value = Number(result?.total ?? 0);
  } catch {
    list.value = [];
    total.value = 0;
  } finally {
    loading.value = false;
  }
}

/** 加载标签使用统计 */
async function loadStats() {
  statsLoading.value = true;
  try {
    const result = await fetchTagStats();
    tagStats.value = (Array.isArray(result) ? result : []) as Array<{ id: string; name: string; count: number }>;
  } catch {
    tagStats.value = [];
  } finally {
    statsLoading.value = false;
  }
}

/** 加载合并弹窗的标签选项 */
async function loadOptions() {
  try {
    const result = await fetchTags({ page: 1, pageSize: 200 });
    tagOptions.value = (result?.list ?? []).map((item: Record<string, any>) => ({
      value: item.id,
      label: `${item.name}（${item.contentCount ?? 0} 次）`,
    }));
  } catch {
    tagOptions.value = [];
  }
}

/** 刷新列表、统计与选项 */
async function refreshAll() {
  await Promise.all([loadList(), loadStats(), loadOptions()]);
}

/**
 * 关键词搜索后回到首页。
 */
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

/** 打开新增弹窗 */
function openCreate() {
  form.id = '';
  form.name = '';
  formOpen.value = true;
}

/**
 * 打开编辑弹窗。
 * @param record 标签记录
 */
function openEdit(record: TagRecord) {
  form.id = record.id;
  form.name = record.name;
  formOpen.value = true;
}

/** 提交新增/编辑 */
async function submitForm() {
  try {
    await formRef.value?.validate();
  } catch {
    return;
  }
  saving.value = true;
  try {
    if (form.id) {
      await updateTag(form.id, { name: form.name.trim() });
      message.success('标签已更新');
    } else {
      await createTag({ name: form.name.trim() });
      message.success('标签已创建');
    }
    formOpen.value = false;
    await refreshAll();
  } finally {
    saving.value = false;
  }
}

/**
 * 删除标签。
 * @param record 标签记录
 */
function handleDelete(record: TagRecord) {
  Modal.confirm({
    title: '确认删除该标签？',
    content: `删除后该标签与内容的关联也会被清理：${record.name}`,
    okText: '删除',
    okType: 'danger',
    cancelText: '取消',
    onOk: async () => {
      await deleteTag(record.id);
      message.success('删除成功');
      await refreshAll();
    },
  });
}

/** 打开合并弹窗 */
function openMerge() {
  mergeForm.sourceTagIds = [];
  mergeForm.targetTagId = undefined;
  mergeOpen.value = true;
}

/** 提交标签合并 */
async function submitMerge() {
  try {
    await mergeFormRef.value?.validate();
  } catch {
    return;
  }
  const target = mergeForm.targetTagId as string;
  if (mergeForm.sourceTagIds.includes(target)) {
    message.warning('目标标签不能同时作为源标签');
    return;
  }
  merging.value = true;
  try {
    const result: any = await mergeTags(mergeForm.sourceTagIds, target);
    message.success(`合并完成：迁移 ${result?.moved ?? 0} 条关联，删除 ${result?.removedTags ?? 0} 个标签`);
    mergeOpen.value = false;
    await refreshAll();
  } finally {
    merging.value = false;
  }
}

onMounted(refreshAll);
</script>

<style scoped>
.tag-search {
  width: 220px;
}
.danger-link {
  color: #cf1322;
}
.tag-stats-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 0;
}
.tag-stats-rank {
  width: 20px;
  height: 20px;
  line-height: 20px;
  text-align: center;
  font-size: 12px;
  border-radius: 50%;
  color: rgba(0, 0, 0, 0.45);
  background: #f0f0f0;
  flex: none;
}
.tag-stats-rank.rank-top {
  color: #fff;
  background: #1677ff;
}
.tag-stats-name {
  width: 96px;
  flex: none;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.tag-stats-progress {
  flex: 1;
}
.tag-stats-count {
  width: 40px;
  text-align: right;
  font-size: 12px;
  color: rgba(0, 0, 0, 0.65);
}
.merge-tip {
  margin-bottom: 12px;
}
</style>
