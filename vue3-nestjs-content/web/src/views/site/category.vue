<template>
  <div class="page-container">
    <div class="page-card">
      <div class="table-toolbar">
        <div class="toolbar-left">
          <a-select
            v-model:value="siteId"
            :options="siteOptions"
            placeholder="请选择站点"
            style="width: 220px"
            @change="loadTree"
          />
          <a-button v-perm="'category:manage'" type="primary" :disabled="!siteId" @click="openCreate(null)">
            新建栏目
          </a-button>
          <a-button :loading="loading" :disabled="!siteId" @click="loadTree">刷新</a-button>
        </div>
        <div class="toolbar-right">
          <span class="form-tip">栏目树按排序值升序展示</span>
        </div>
      </div>
      <a-table
        :columns="columns"
        :data-source="tree"
        :loading="loading"
        :pagination="false"
        :expanded-row-keys="expandedKeys"
        row-key="id"
        size="middle"
        @expanded-rows-change="handleExpandedChange"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'name'">
            <span class="category-name">{{ record.name }}</span>
          </template>
          <template v-else-if="column.key === 'modelName'">
            {{ record.modelName || '未绑定模型' }}
          </template>
          <template v-else-if="column.key === 'sortRule'">
            {{ sortRuleLabel(record.sortRule) }}
          </template>
          <template v-else-if="column.key === 'status'">
            <StatusTag :status="record.status" />
          </template>
          <template v-else-if="column.key === 'contentCount'">
            <a-tag color="blue">{{ record.contentCount ?? 0 }}</a-tag>
          </template>
          <template v-else-if="column.key === 'action'">
            <a-space>
              <a-button v-perm="'category:manage'" type="link" size="small" @click="openCreate(record)">
                新增子栏目
              </a-button>
              <a-button v-perm="'category:manage'" type="link" size="small" @click="openEdit(record)">编辑</a-button>
              <a-button v-perm="'category:manage'" type="link" size="small" @click="openMove(record)">移动</a-button>
              <a-button v-perm="'category:manage'" type="link" size="small" danger @click="confirmRemove(record)">
                删除
              </a-button>
            </a-space>
          </template>
        </template>
        <template #emptyText>
          <a-empty :description="siteId ? '暂无栏目，请先新建' : '请先选择站点'" />
        </template>
      </a-table>
    </div>

    <a-modal
      v-model:open="modalOpen"
      :title="form.id ? '编辑栏目' : '新建栏目'"
      :confirm-loading="saving"
      ok-text="保存"
      cancel-text="取消"
      @ok="submitForm"
    >
      <a-form ref="formRef" :model="form" layout="vertical">
        <a-form-item label="栏目名称" name="name" :rules="[{ required: true, message: '请输入栏目名称' }]">
          <a-input v-model:value="form.name" placeholder="如：时政新闻" allow-clear />
        </a-form-item>
        <a-row :gutter="12">
          <a-col :span="12">
            <a-form-item label="栏目链接" name="url">
              <a-input v-model:value="form.url" placeholder="如 /news" allow-clear />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="模板标识" name="template">
              <a-input v-model:value="form.template" placeholder="如 list.html" allow-clear />
            </a-form-item>
          </a-col>
        </a-row>
        <a-row :gutter="12">
          <a-col :span="12">
            <a-form-item label="内容模型" name="modelId">
              <a-select
                v-model:value="form.modelId"
                :options="modelOptions"
                placeholder="请选择内容模型"
                allow-clear
                show-search
                option-filter-prop="label"
              />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="排序规则" name="sortRule">
              <a-select v-model:value="form.sortRule" :options="sortRuleOptions" />
            </a-form-item>
          </a-col>
        </a-row>
        <a-row :gutter="12">
          <a-col :span="12">
            <a-form-item label="排序值" name="sort">
              <a-input-number v-model:value="form.sort" :min="0" :max="9999" class="full-width" />
            </a-form-item>
          </a-col>
          <a-col v-if="form.id" :span="12">
            <a-form-item label="状态" name="status">
              <a-select v-model:value="form.status" :options="statusOptions" />
            </a-form-item>
          </a-col>
        </a-row>
        <div v-if="form.parentId" class="form-tip">当前为子栏目，父栏目不可在此修改，请使用「移动」功能。</div>
      </a-form>
    </a-modal>

    <a-modal
      v-model:open="moveOpen"
      title="移动栏目"
      :confirm-loading="moving"
      ok-text="保存"
      cancel-text="取消"
      @ok="submitMove"
    >
      <a-form layout="vertical">
        <a-form-item label="目标父栏目">
          <a-tree-select
            v-model:value="moveForm.parentId"
            :tree-data="parentTreeData"
            placeholder="不选则移动到根级"
            allow-clear
            tree-default-expand-all
          />
        </a-form-item>
        <a-form-item label="排序值">
          <a-input-number v-model:value="moveForm.sort" :min="0" :max="9999" class="full-width" />
        </a-form-item>
        <div class="form-tip">不能移动到自身或子栏目下。</div>
      </a-form>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { Modal, message } from 'ant-design-vue';
import StatusTag from '@/components/StatusTag.vue';
import {
  createCategory,
  deleteCategory,
  fetchCategoryTree,
  fetchModels,
  moveCategory,
  updateCategory,
} from '@/api/content';
import { fetchSites } from '@/api/site';

const loading = ref(false);
const saving = ref(false);
const moving = ref(false);
const modalOpen = ref(false);
const moveOpen = ref(false);
const formRef = ref<any>(null);

const sites = ref<Array<Record<string, any>>>([]);
const models = ref<Array<Record<string, any>>>([]);
const siteId = ref<string | undefined>(undefined);
const tree = ref<Array<Record<string, any>>>([]);
const expandedKeys = ref<string[]>([]);

/** 栏目表单 */
const form = reactive({
  id: '',
  parentId: '',
  name: '',
  url: '',
  template: '',
  modelId: undefined as string | undefined,
  sortRule: 'WEIGHT_DESC',
  sort: 0,
  status: 'ACTIVE',
});

/** 移动表单 */
const moveForm = reactive({ id: '', parentId: undefined as string | undefined, sort: 0 });
const movingRecord = ref<Record<string, any> | null>(null);

/** 站点下拉选项 */
const siteOptions = computed(() => sites.value.map((item) => ({ label: item.name, value: item.id })));

/** 模型下拉选项 */
const modelOptions = computed(() =>
  models.value.map((item) => ({ label: `${item.name}（${item.code}）`, value: item.id })),
);

/** 状态下拉 */
const statusOptions = [
  { label: '启用', value: 'ACTIVE' },
  { label: '停用', value: 'DISABLED' },
];

/** 排序规则下拉 */
const sortRuleOptions = [
  { label: '权重降序', value: 'WEIGHT_DESC' },
  { label: '发布时间降序', value: 'PUBLISHED_AT_DESC' },
];

/** 表格列定义（树形表格） */
const columns: Array<Record<string, unknown>> = [
  { title: '栏目名称', key: 'name', dataIndex: 'name', width: 240 },
  { title: '链接', key: 'url', dataIndex: 'url', width: 160 },
  { title: '内容模型', key: 'modelName', width: 160 },
  { title: '排序规则', key: 'sortRule', width: 140 },
  { title: '排序', key: 'sort', dataIndex: 'sort', width: 90 },
  { title: '状态', key: 'status', dataIndex: 'status', width: 100 },
  { title: '内容数', key: 'contentCount', width: 100 },
  { title: '操作', key: 'action', width: 280, fixed: 'right' },
];

/** 移动弹窗的目标父栏目树数据 */
const parentTreeData = computed(() => {
  const disabledIds = movingRecord.value ? collectIds(movingRecord.value) : new Set<string>();
  return buildTreeSelectData(tree.value, disabledIds);
});

/**
 * 收集节点自身及全部子孙 id。
 * @param node 树节点
 */
function collectIds(node: Record<string, any>): Set<string> {
  const ids = new Set<string>();
  const walk = (item: Record<string, any>) => {
    ids.add(String(item.id));
    (item.children ?? []).forEach((child: Record<string, any>) => walk(child));
  };
  walk(node);
  return ids;
}

/**
 * 转换为 TreeSelect 数据结构。
 * @param nodes 栏目树
 * @param disabledIds 禁用的节点 id 集合
 */
function buildTreeSelectData(
  nodes: Array<Record<string, any>>,
  disabledIds: Set<string>,
): Array<Record<string, any>> {
  return nodes.map((node) => ({
    value: node.id,
    title: node.name,
    disabled: disabledIds.has(String(node.id)),
    children: node.children?.length ? buildTreeSelectData(node.children, disabledIds) : undefined,
  }));
}

/**
 * 排序规则中文标签。
 * @param value 排序规则
 */
function sortRuleLabel(value?: string) {
  return value === 'PUBLISHED_AT_DESC' ? '发布时间降序' : '权重降序';
}

/**
 * 加载栏目树并默认展开全部节点。
 */
async function loadTree() {
  if (!siteId.value) {
    tree.value = [];
    expandedKeys.value = [];
    return;
  }
  loading.value = true;
  try {
    tree.value = (await fetchCategoryTree(siteId.value)) ?? [];
    expandedKeys.value = collectAllKeys(tree.value);
  } finally {
    loading.value = false;
  }
}

/**
 * 收集树中全部节点 id（用于默认展开）。
 * @param nodes 栏目树
 */
function collectAllKeys(nodes: Array<Record<string, any>>): string[] {
  const keys: string[] = [];
  const walk = (items: Array<Record<string, any>>) => {
    items.forEach((item) => {
      keys.push(String(item.id));
      if (item.children?.length) walk(item.children);
    });
  };
  walk(nodes);
  return keys;
}

/**
 * 同步树形表格的展开行。
 * @param keys 当前展开的行 key
 */
function handleExpandedChange(keys: Array<string | number>) {
  expandedKeys.value = keys.map(String);
}

/**
 * 加载站点与内容模型下拉数据。
 */
async function loadOptions() {
  try {
    const [siteList, modelList] = await Promise.all([fetchSites(), fetchModels()]);
    sites.value = siteList ?? [];
    models.value = modelList ?? [];
  } catch {
    sites.value = [];
    models.value = [];
  }
  if (!siteId.value && sites.value.length) {
    siteId.value = String(sites.value[0].id);
    await loadTree();
  }
}

/**
 * 打开新建栏目弹窗。
 * @param parent 父栏目（为空表示根级）
 */
function openCreate(parent: Record<string, any> | null) {
  if (!siteId.value) {
    message.warning('请先选择站点');
    return;
  }
  form.id = '';
  form.parentId = parent ? String(parent.id) : '';
  form.name = '';
  form.url = '';
  form.template = '';
  form.modelId = undefined;
  form.sortRule = 'WEIGHT_DESC';
  form.sort = 0;
  form.status = 'ACTIVE';
  modalOpen.value = true;
}

/**
 * 打开编辑栏目弹窗并回填数据。
 * @param record 栏目记录
 */
function openEdit(record: Record<string, any>) {
  form.id = String(record.id ?? '');
  form.parentId = record.parentId ? String(record.parentId) : '';
  form.name = String(record.name ?? '');
  form.url = String(record.url ?? '');
  form.template = String(record.template ?? '');
  form.modelId = record.modelId ? String(record.modelId) : undefined;
  form.sortRule = String(record.sortRule ?? 'WEIGHT_DESC');
  form.sort = Number(record.sort ?? 0);
  form.status = String(record.status ?? 'ACTIVE');
  modalOpen.value = true;
}

/** 提交栏目表单（新建 / 编辑） */
async function submitForm() {
  try {
    await formRef.value?.validate();
  } catch {
    return;
  }
  saving.value = true;
  try {
    if (form.id) {
      await updateCategory(form.id, {
        name: form.name.trim(),
        url: form.url.trim() || undefined,
        template: form.template.trim() || undefined,
        modelId: form.modelId || null,
        sortRule: form.sortRule,
        sort: form.sort,
        status: form.status,
      });
      message.success('栏目已更新');
    } else {
      await createCategory({
        siteId: siteId.value,
        parentId: form.parentId || null,
        name: form.name.trim(),
        url: form.url.trim() || undefined,
        template: form.template.trim() || undefined,
        modelId: form.modelId || undefined,
        sortRule: form.sortRule,
        sort: form.sort,
      });
      message.success('栏目已创建');
    }
    modalOpen.value = false;
    await loadTree();
  } finally {
    saving.value = false;
  }
}

/**
 * 打开移动栏目弹窗。
 * @param record 栏目记录
 */
function openMove(record: Record<string, any>) {
  movingRecord.value = record;
  moveForm.id = String(record.id ?? '');
  moveForm.parentId = record.parentId ? String(record.parentId) : undefined;
  moveForm.sort = Number(record.sort ?? 0);
  moveOpen.value = true;
}

/** 提交栏目移动 */
async function submitMove() {
  moving.value = true;
  try {
    await moveCategory(moveForm.id, { parentId: moveForm.parentId ?? null, sort: moveForm.sort });
    message.success('栏目已移动');
    moveOpen.value = false;
    await loadTree();
  } finally {
    moving.value = false;
  }
}

/**
 * 删除栏目（含内容或子栏目时后端拒绝）。
 * @param record 栏目记录
 */
function confirmRemove(record: Record<string, any>) {
  Modal.confirm({
    title: '确认删除该栏目？',
    content: `栏目「${record.name}」下若存在内容或子栏目将无法删除。`,
    okText: '删除',
    okType: 'danger',
    cancelText: '取消',
    async onOk() {
      await deleteCategory(String(record.id));
      message.success('已删除');
      await loadTree();
    },
  });
}

onMounted(loadOptions);
</script>

<style scoped>
.category-name {
  font-weight: 500;
}
.table-toolbar {
  align-items: center;
}
</style>
