<template>
  <div class="page-container">
    <div class="page-card">
      <ProTable
        :columns="columns"
        :data-source="pagedSlots"
        :loading="loading"
        :total="slots.length"
        :page="page"
        :page-size="pageSize"
        @page-change="handlePageChange"
      >
        <template #toolbar>
          <a-space>
            <a-button v-perm="'recommend:manage'" type="primary" @click="openCreate">新建推荐位</a-button>
            <a-button :loading="loading" @click="load">刷新</a-button>
          </a-space>
        </template>
        <template #search>
          <span class="form-tip">共 {{ slots.length }} 个推荐位</span>
        </template>
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'site'">
            {{ siteName(record.siteId) }}
          </template>
          <template v-else-if="column.key === 'fillMode'">
            <a-tag :color="record.fillMode === 'RULE' ? 'purple' : 'blue'">
              {{ record.fillMode === 'RULE' ? '规则填充' : '手动编排' }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'itemCount'">
            <a-tag color="blue">{{ record.itemCount ?? 0 }}</a-tag>
          </template>
          <template v-else-if="column.key === 'period'">
            {{ formatTime(record.startAt) }} ~ {{ formatTime(record.endAt) }}
          </template>
          <template v-else-if="column.key === 'action'">
            <a-space>
              <a-button v-perm="'recommend:manage'" type="link" size="small" @click="openEdit(record)">
                编辑
              </a-button>
              <a-button v-perm="'recommend:manage'" type="link" size="small" @click="openItems(record)">
                条目
              </a-button>
              <a-button type="link" size="small" @click="openPreview(record)">预览</a-button>
              <a-button v-perm="'recommend:manage'" type="link" size="small" danger @click="confirmRemove(record)">
                删除
              </a-button>
            </a-space>
          </template>
        </template>
      </ProTable>
    </div>

    <a-modal
      v-model:open="modalOpen"
      :title="slotForm.id ? '编辑推荐位' : '新建推荐位'"
      :confirm-loading="saving"
      width="680px"
      ok-text="保存"
      cancel-text="取消"
      @ok="submitForm"
    >
      <a-form ref="formRef" :model="slotForm" layout="vertical">
        <a-row :gutter="12">
          <a-col :span="12">
            <a-form-item label="推荐位名称" name="name" :rules="[{ required: true, message: '请输入推荐位名称' }]">
              <a-input v-model:value="slotForm.name" placeholder="如：首页头条" allow-clear />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="所属站点" name="siteId" :rules="[{ required: true, message: '请选择站点' }]">
              <a-select v-model:value="slotForm.siteId" :options="siteOptions" placeholder="请选择站点" />
            </a-form-item>
          </a-col>
        </a-row>
        <a-row :gutter="12">
          <a-col :span="12">
            <a-form-item label="展示位置" name="position" :rules="[{ required: true, message: '请输入展示位置' }]">
              <a-input v-model:value="slotForm.position" placeholder="如 home-top" allow-clear />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="展示尺寸" name="size">
              <a-input v-model:value="slotForm.size" placeholder="如 4x1" allow-clear />
            </a-form-item>
          </a-col>
        </a-row>
        <a-row :gutter="12">
          <a-col :span="12">
            <a-form-item label="填充方式" name="fillMode">
              <a-select v-model:value="slotForm.fillMode" :options="fillModeOptions" />
            </a-form-item>
          </a-col>
          <a-col v-if="slotForm.fillMode === 'RULE'" :span="12">
            <a-form-item label="填充条数" name="ruleLimit">
              <a-input-number v-model:value="slotForm.ruleLimit" :min="1" :max="50" class="full-width" />
            </a-form-item>
          </a-col>
        </a-row>
        <a-form-item v-if="slotForm.fillMode === 'RULE'" label="规则栏目" name="ruleCategoryId">
          <a-select
            v-model:value="slotForm.ruleCategoryId"
            :options="ruleCategoryOptions"
            placeholder="不选则按全站已发布内容填充"
            allow-clear
            show-search
            option-filter-prop="label"
          />
        </a-form-item>
        <a-row :gutter="12">
          <a-col :span="12">
            <a-form-item label="生效开始时间" name="startAt">
              <a-date-picker
                v-model:value="slotForm.startAt"
                show-time
                format="YYYY-MM-DD HH:mm"
                class="full-width"
                placeholder="不填表示立即生效"
              />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="生效结束时间" name="endAt">
              <a-date-picker
                v-model:value="slotForm.endAt"
                show-time
                format="YYYY-MM-DD HH:mm"
                class="full-width"
                placeholder="不填表示长期生效"
              />
            </a-form-item>
          </a-col>
        </a-row>
        <div class="form-tip">规则填充按发布时间倒序自动取数；手动编排需在「条目」中维护内容顺序。</div>
      </a-form>
    </a-modal>

    <a-modal
      v-model:open="itemsOpen"
      :title="`条目管理 - ${itemsSlotName}`"
      :confirm-loading="itemsSaving"
      width="720px"
      ok-text="保存"
      cancel-text="取消"
      @ok="submitItems"
    >
      <a-spin :spinning="itemsLoading">
        <a-form layout="vertical">
          <a-form-item label="已发布内容（可多选）">
            <a-select
              v-model:value="selectedIds"
              mode="multiple"
              :options="contentOptions"
              placeholder="选择要投放的内容"
              allow-clear
              show-search
              option-filter-prop="label"
            />
          </a-form-item>
        </a-form>
        <div class="form-tip">下方顺序即展示顺序，保存将全量替换现有条目。</div>
        <a-empty v-if="!selectedIds.length" description="尚未选择内容" />
        <div v-else class="ordered-list">
          <div v-for="(id, index) in selectedIds" :key="id" class="ordered-item">
            <span class="ordered-index">{{ index + 1 }}</span>
            <span class="ordered-title">{{ contentLabel(id) }}</span>
            <a-space>
              <a-button type="link" size="small" :disabled="index === 0" @click="moveItem(index, -1)">上移</a-button>
              <a-button
                type="link"
                size="small"
                :disabled="index === selectedIds.length - 1"
                @click="moveItem(index, 1)"
              >
                下移
              </a-button>
              <a-button type="link" size="small" danger @click="removeItem(index)">移除</a-button>
            </a-space>
          </div>
        </div>
      </a-spin>
    </a-modal>

    <a-modal v-model:open="previewOpen" :title="`推荐位预览 - ${previewName}`" :footer="null" width="760px">
      <a-spin :spinning="previewLoading">
        <a-alert
          v-if="!previewActive"
          type="warning"
          show-icon
          message="当前不在生效时间内，线上不会展示该推荐位"
          class="preview-alert"
        />
        <a-empty v-if="!previewItems.length" description="暂无预览内容" />
        <div v-else class="preview-grid">
          <div v-for="item in previewItems" :key="item.id" class="preview-card">
            <a-image
              v-if="item.coverUrl"
              :src="item.coverUrl"
              :height="110"
              width="100%"
              class="preview-cover"
            />
            <div v-else class="preview-cover preview-cover-empty text-muted">无封面</div>
            <div class="preview-title" :title="item.title">{{ item.title || '-' }}</div>
            <div class="text-muted preview-time">{{ formatTime(item.publishedAt) }}</div>
          </div>
        </div>
      </a-spin>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { Modal, message } from 'ant-design-vue';
import dayjs, { type Dayjs } from 'dayjs';
import ProTable from '@/components/ProTable.vue';
import {
  createRecommendSlot,
  deleteRecommendSlot,
  fetchRecommendSlots,
  fetchSites,
  previewRecommendSlot,
  saveRecommendItems,
  updateRecommendSlot,
} from '@/api/site';
import { fetchCategoryTree, fetchContents } from '@/api/content';

const loading = ref(false);
const saving = ref(false);
const modalOpen = ref(false);
const formRef = ref<any>(null);

const slots = ref<Array<Record<string, any>>>([]);
const sites = ref<Array<Record<string, any>>>([]);
const categories = ref<Array<Record<string, any>>>([]);
const page = ref(1);
const pageSize = ref(10);

const itemsOpen = ref(false);
const itemsLoading = ref(false);
const itemsSaving = ref(false);
const itemsSlotId = ref('');
const itemsSlotName = ref('');
const contents = ref<Array<Record<string, any>>>([]);
const selectedIds = ref<string[]>([]);

const previewOpen = ref(false);
const previewLoading = ref(false);
const previewName = ref('');
const previewActive = ref(true);
const previewItems = ref<Array<Record<string, any>>>([]);

/** 推荐位表单 */
const slotForm = reactive({
  id: '',
  name: '',
  siteId: undefined as string | undefined,
  position: '',
  size: '',
  fillMode: 'MANUAL',
  ruleCategoryId: undefined as string | undefined,
  ruleLimit: 10,
  startAt: null as Dayjs | null,
  endAt: null as Dayjs | null,
});

/** 表格列定义 */
const columns: Array<Record<string, unknown>> = [
  { title: '推荐位名称', key: 'name', dataIndex: 'name', width: 200 },
  { title: '所属站点', key: 'site', width: 150 },
  { title: '展示位置', key: 'position', dataIndex: 'position', width: 150 },
  { title: '尺寸', key: 'size', dataIndex: 'size', width: 100 },
  { title: '填充方式', key: 'fillMode', width: 120 },
  { title: '条目数', key: 'itemCount', width: 100 },
  { title: '生效时间', key: 'period', width: 300 },
  { title: '操作', key: 'action', width: 240, fixed: 'right' },
];

/** 站点下拉 */
const siteOptions = computed(() => sites.value.map((item) => ({ label: item.name, value: item.id })));

/** 规则栏目下拉（按所选站点过滤） */
const ruleCategoryOptions = computed(() =>
  categories.value
    .filter((item) => !slotForm.siteId || item.siteId === slotForm.siteId)
    .map((item) => ({ label: item.name, value: item.id })),
);

/** 填充方式下拉 */
const fillModeOptions = [
  { label: '手动编排', value: 'MANUAL' },
  { label: '规则填充', value: 'RULE' },
];

/** 已发布内容下拉 */
const contentOptions = computed(() =>
  contents.value.map((item) => ({
    label: `${item.title}${item.category?.name ? `（${item.category.name}）` : ''}`,
    value: item.id,
  })),
);

/** 当前页推荐位（接口返回数组，前端本地分页） */
const pagedSlots = computed(() => {
  const start = (page.value - 1) * pageSize.value;
  return slots.value.slice(start, start + pageSize.value);
});

/**
 * 加载推荐位列表。
 */
async function load() {
  loading.value = true;
  try {
    const raw = await fetchRecommendSlots();
    const rows = Array.isArray(raw)
      ? raw
      : ((raw as unknown as { list?: Array<Record<string, any>> }).list ?? []);
    slots.value = rows;
  } finally {
    loading.value = false;
  }
}

/**
 * 加载站点与栏目下拉数据。
 */
async function loadOptions() {
  try {
    const [siteList, categoryList] = await Promise.all([fetchSites(), fetchCategoryTree()]);
    sites.value = siteList ?? [];
    categories.value = categoryList ?? [];
  } catch {
    sites.value = [];
    categories.value = [];
  }
}

/**
 * 分页变化（本地分页）。
 * @param current 当前页
 * @param size 每页条数
 */
function handlePageChange(current: number, size: number) {
  page.value = current;
  pageSize.value = size;
}

/**
 * 站点名称。
 * @param siteId 站点 id
 */
function siteName(siteId?: string) {
  const site = sites.value.find((item) => item.id === siteId);
  return site ? site.name : siteId || '-';
}

/**
 * 格式化时间。
 * @param value 时间字符串
 */
function formatTime(value?: string) {
  return value ? dayjs(value).format('YYYY-MM-DD HH:mm') : '-';
}

/** 打开新建推荐位弹窗 */
function openCreate() {
  slotForm.id = '';
  slotForm.name = '';
  slotForm.siteId = sites.value.length ? String(sites.value[0].id) : undefined;
  slotForm.position = '';
  slotForm.size = '';
  slotForm.fillMode = 'MANUAL';
  slotForm.ruleCategoryId = undefined;
  slotForm.ruleLimit = 10;
  slotForm.startAt = null;
  slotForm.endAt = null;
  modalOpen.value = true;
}

/**
 * 打开编辑推荐位弹窗并回填数据。
 * @param record 推荐位记录
 */
function openEdit(record: Record<string, any>) {
  const rule = (record.rule ?? {}) as Record<string, any>;
  slotForm.id = String(record.id ?? '');
  slotForm.name = String(record.name ?? '');
  slotForm.siteId = record.siteId ? String(record.siteId) : undefined;
  slotForm.position = String(record.position ?? '');
  slotForm.size = String(record.size ?? '');
  slotForm.fillMode = String(record.fillMode ?? 'MANUAL');
  slotForm.ruleCategoryId = rule.categoryId ? String(rule.categoryId) : undefined;
  slotForm.ruleLimit = Number(rule.limit ?? 10) || 10;
  slotForm.startAt = record.startAt ? dayjs(record.startAt) : null;
  slotForm.endAt = record.endAt ? dayjs(record.endAt) : null;
  modalOpen.value = true;
}

/** 提交推荐位表单 */
async function submitForm() {
  try {
    await formRef.value?.validate();
  } catch {
    return;
  }
  const payload: Record<string, unknown> = {
    name: slotForm.name.trim(),
    siteId: slotForm.siteId,
    position: slotForm.position.trim(),
    size: slotForm.size.trim() || undefined,
    fillMode: slotForm.fillMode,
    rule: slotForm.fillMode === 'RULE' ? { categoryId: slotForm.ruleCategoryId, limit: slotForm.ruleLimit } : {},
    startAt: slotForm.startAt ? slotForm.startAt.toISOString() : '',
    endAt: slotForm.endAt ? slotForm.endAt.toISOString() : '',
  };
  saving.value = true;
  try {
    if (slotForm.id) {
      await updateRecommendSlot(slotForm.id, payload);
      message.success('推荐位已更新');
    } else {
      await createRecommendSlot(payload);
      message.success('推荐位已创建');
    }
    modalOpen.value = false;
    await load();
  } finally {
    saving.value = false;
  }
}

/**
 * 打开条目管理弹窗，加载已发布内容与现有条目。
 * @param record 推荐位记录
 */
async function openItems(record: Record<string, any>) {
  itemsSlotId.value = String(record.id ?? '');
  itemsSlotName.value = String(record.name ?? '');
  selectedIds.value = [];
  itemsOpen.value = true;
  itemsLoading.value = true;
  try {
    const result = await fetchContents({ status: 'PUBLISHED', pageSize: 100 });
    contents.value = result.list ?? [];
    if (record.fillMode === 'RULE') return;
    try {
      const raw = await previewRecommendSlot(itemsSlotId.value);
      const data = raw as unknown as { items?: Array<Record<string, any>> };
      selectedIds.value = (data.items ?? []).map((item) => String(item.id));
    } catch {
      selectedIds.value = [];
    }
  } finally {
    itemsLoading.value = false;
  }
}

/**
 * 内容标题（条目排序列表展示用）。
 * @param contentId 内容 id
 */
function contentLabel(contentId: string) {
  const content = contents.value.find((item) => item.id === contentId);
  return content ? content.title : contentId;
}

/**
 * 调整已选内容顺序。
 * @param index 当前位置
 * @param offset 偏移量（-1 上移 / 1 下移）
 */
function moveItem(index: number, offset: number) {
  const target = index + offset;
  if (target < 0 || target >= selectedIds.value.length) return;
  const next = [...selectedIds.value];
  const [current] = next.splice(index, 1);
  next.splice(target, 0, current);
  selectedIds.value = next;
}

/**
 * 从已选内容中移除指定项。
 * @param index 当前位置
 */
function removeItem(index: number) {
  selectedIds.value.splice(index, 1);
}

/** 保存推荐位条目（按当前顺序全量替换） */
async function submitItems() {
  itemsSaving.value = true;
  try {
    await saveRecommendItems(itemsSlotId.value, selectedIds.value);
    message.success('条目已保存');
    itemsOpen.value = false;
    await load();
  } finally {
    itemsSaving.value = false;
  }
}

/**
 * 打开推荐位预览弹窗。
 * @param record 推荐位记录
 */
async function openPreview(record: Record<string, any>) {
  previewOpen.value = true;
  previewLoading.value = true;
  previewName.value = String(record.name ?? '');
  previewItems.value = [];
  previewActive.value = true;
  try {
    const raw = await previewRecommendSlot(String(record.id));
    const data = raw as unknown as { items?: Array<Record<string, any>>; active?: boolean };
    previewItems.value = data.items ?? [];
    previewActive.value = data.active !== false;
  } finally {
    previewLoading.value = false;
  }
}

/**
 * 删除推荐位（二次确认）。
 * @param record 推荐位记录
 */
function confirmRemove(record: Record<string, any>) {
  Modal.confirm({
    title: '确认删除该推荐位？',
    content: `推荐位「${record.name}」及其条目将被删除。`,
    okText: '删除',
    okType: 'danger',
    cancelText: '取消',
    async onOk() {
      await deleteRecommendSlot(String(record.id));
      message.success('已删除');
      await load();
    },
  });
}

onMounted(async () => {
  await Promise.all([load(), loadOptions()]);
});
</script>

<style scoped>
.preview-alert {
  margin-bottom: 12px;
}
.preview-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}
.preview-card {
  border: 1px solid #f0f0f0;
  border-radius: 6px;
  padding: 8px;
  background: #fff;
}
.preview-cover {
  object-fit: cover;
  border-radius: 4px;
  overflow: hidden;
}
.preview-cover-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 110px;
  background: #fafafa;
  font-size: 12px;
}
.preview-title {
  margin-top: 6px;
  font-size: 13px;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.preview-time {
  font-size: 12px;
}
.ordered-list {
  margin-top: 8px;
  max-height: 260px;
  overflow: auto;
}
.ordered-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border-bottom: 1px dashed #f0f0f0;
}
.ordered-index {
  width: 22px;
  height: 22px;
  line-height: 22px;
  text-align: center;
  border-radius: 50%;
  background: #f0f5ff;
  color: #1677ff;
  font-size: 12px;
  flex-shrink: 0;
}
.ordered-title {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
