<template>
  <div class="page-container">
    <a-card :bordered="false" class="page-card">
      <div class="table-toolbar">
        <div class="toolbar-left">
          <a-space wrap>
            <a-button v-perm="'classification:manage'" type="primary" @click="openCreate()">
              <PlusOutlined />
              新增分类
            </a-button>
            <a-button :loading="loading" @click="loadTree">
              <ReloadOutlined />
              刷新
            </a-button>
          </a-space>
        </div>
        <div class="toolbar-right text-muted">共 {{ nodeCount }} 个分类（含子分类）</div>
      </div>

      <a-table
        :columns="columns"
        :data-source="treeData"
        :loading="loading"
        :pagination="false"
        :default-expand-all-rows="true"
        row-key="id"
        size="middle"
      >
        <template #emptyText>
          <a-empty description="暂无分类，点击「新增分类」创建" />
        </template>
        <template #bodyCell="{ column, record }">
          <template v-if="column.dataIndex === 'name'">
            <a-tag v-if="!record.parentId" color="blue">顶级</a-tag>
            <span>{{ record.name }}</span>
          </template>
          <template v-else-if="column.dataIndex === 'contentCount'">
            {{ record.contentCount ?? 0 }}
          </template>
          <template v-else-if="column.dataIndex === 'sort'">
            {{ record.sort ?? 0 }}
          </template>
          <template v-else-if="column.dataIndex === 'createdAt'">
            {{ formatTime(record.createdAt) }}
          </template>
          <template v-else-if="column.dataIndex === 'action'">
            <a-space>
              <a v-perm="'classification:manage'" @click="openCreate(record)">新增子分类</a>
              <a v-perm="'classification:manage'" @click="openEdit(record)">编辑</a>
              <a v-perm="'classification:manage'" class="danger-link" @click="handleDelete(record)">删除</a>
            </a-space>
          </template>
        </template>
      </a-table>
    </a-card>

    <!-- 新增/编辑分类 -->
    <a-modal
      v-model:open="formOpen"
      :title="form.id ? '编辑分类' : form.parentId ? '新增子分类' : '新增分类'"
      :confirm-loading="saving"
      destroy-on-close
      @ok="submitForm"
    >
      <a-form ref="formRef" :model="form" :rules="rules" layout="vertical">
        <a-form-item label="上级分类" name="parentId">
          <a-tree-select
            v-model:value="form.parentId"
            :tree-data="parentTreeData"
            :field-names="{ label: 'name', value: 'id', children: 'children' }"
            placeholder="不选择则为顶级分类"
            allow-clear
            tree-default-expand-all
            class="full-width"
          />
        </a-form-item>
        <a-form-item label="分类名称" name="name">
          <a-input v-model:value="form.name" :maxlength="50" placeholder="请输入分类名称" />
        </a-form-item>
        <a-form-item label="排序值" name="sort">
          <a-input-number v-model:value="form.sort" :min="0" :max="9999" class="full-width" placeholder="数值越小越靠前" />
        </a-form-item>
      </a-form>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import type { FormInstance } from 'ant-design-vue';
import { message, Modal } from 'ant-design-vue';
import { PlusOutlined, ReloadOutlined } from '@ant-design/icons-vue';
import dayjs from 'dayjs';
import {
  createClassification,
  deleteClassification,
  fetchClassificationTree,
  updateClassification,
} from '@/api/taxonomy';

/** 分类树节点 */
interface ClassificationNode {
  id: string;
  parentId?: string | null;
  name: string;
  sort?: number;
  contentCount?: number;
  createdAt?: string;
  children?: ClassificationNode[];
  [key: string]: any;
}

/** 表格列定义 */
const columns: Array<Record<string, any>> = [
  { title: '分类名称', dataIndex: 'name', key: 'name', width: 280 },
  { title: '内容数', dataIndex: 'contentCount', key: 'contentCount', width: 100 },
  { title: '排序', dataIndex: 'sort', key: 'sort', width: 90 },
  { title: '创建时间', dataIndex: 'createdAt', key: 'createdAt', width: 180 },
  { title: '操作', dataIndex: 'action', key: 'action', width: 220 },
];

const treeData = ref<ClassificationNode[]>([]);
const loading = ref(false);

const formOpen = ref(false);
const saving = ref(false);
const formRef = ref<FormInstance>();
const form = reactive<{ id: string; parentId?: string; name: string; sort: number }>({
  id: '',
  parentId: undefined,
  name: '',
  sort: 0,
});

/** 分类表单校验规则 */
const rules: Record<string, any> = {
  name: [{ required: true, message: '请输入分类名称', trigger: 'blur' }],
};

/** 分类节点总数（含子分类） */
const nodeCount = computed(() => countNodes(treeData.value));

/**
 * 递归统计节点数量。
 * @param nodes 分类节点列表
 */
function countNodes(nodes: ClassificationNode[]): number {
  return nodes.reduce((sum, node) => sum + 1 + countNodes(node.children ?? []), 0);
}

/**
 * 供上级分类选择器使用的树（编辑时剔除自身及其子树，避免成环）。
 */
const parentTreeData = computed(() => {
  if (!form.id) return treeData.value;
  return removeSubtree(treeData.value, form.id);
});

/**
 * 从树中移除指定节点及其子树。
 * @param nodes 分类节点列表
 * @param id 需要移除的节点 id
 */
function removeSubtree(nodes: ClassificationNode[], id: string): ClassificationNode[] {
  return nodes
    .filter((node) => node.id !== id)
    .map((node) => ({ ...node, children: node.children ? removeSubtree(node.children, id) : undefined }));
}

/**
 * 时间格式化。
 * @param value 时间值
 */
function formatTime(value?: string): string {
  return value ? dayjs(value).format('YYYY-MM-DD HH:mm') : '-';
}

/** 加载分类树 */
async function loadTree() {
  loading.value = true;
  try {
    const result = await fetchClassificationTree();
    treeData.value = (Array.isArray(result) ? result : []) as ClassificationNode[];
  } catch {
    treeData.value = [];
  } finally {
    loading.value = false;
  }
}

/**
 * 打开新增弹窗。
 * @param parent 父分类节点，缺省为顶级分类
 */
function openCreate(parent?: ClassificationNode) {
  form.id = '';
  form.parentId = parent?.id;
  form.name = '';
  form.sort = 0;
  formOpen.value = true;
}

/**
 * 打开编辑弹窗。
 * @param record 分类节点
 */
function openEdit(record: ClassificationNode) {
  form.id = record.id;
  form.parentId = record.parentId ?? undefined;
  form.name = record.name;
  form.sort = Number(record.sort ?? 0);
  formOpen.value = true;
}

/** 提交新增/编辑分类 */
async function submitForm() {
  try {
    await formRef.value?.validate();
  } catch {
    return;
  }
  saving.value = true;
  try {
    const payload = {
      name: form.name.trim(),
      parentId: form.parentId ?? null,
      sort: Number(form.sort ?? 0),
    };
    if (form.id) {
      await updateClassification(form.id, payload);
      message.success('分类已更新');
    } else {
      await createClassification(payload);
      message.success('分类已创建');
    }
    formOpen.value = false;
    await loadTree();
  } finally {
    saving.value = false;
  }
}

/**
 * 删除分类（存在子分类或内容时后端拒绝）。
 * @param record 分类节点
 */
function handleDelete(record: ClassificationNode) {
  Modal.confirm({
    title: '确认删除该分类？',
    content: `分类下存在子分类或内容时无法删除：${record.name}`,
    okText: '删除',
    okType: 'danger',
    cancelText: '取消',
    onOk: async () => {
      await deleteClassification(record.id);
      message.success('删除成功');
      await loadTree();
    },
  });
}

onMounted(loadTree);
</script>

<style scoped>
.danger-link {
  color: #cf1322;
}
</style>
