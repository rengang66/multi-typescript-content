<template>
  <div class="page-container">
    <div class="page-card">
      <div class="table-toolbar">
        <div class="toolbar-left">
          <a-button v-perm="'audit-flow:manage'" type="primary" @click="openCreate">新建流程</a-button>
          <a-button :loading="loading" @click="loadFlows">刷新</a-button>
        </div>
        <div class="toolbar-right">
          <span class="form-tip">匹配顺序：栏目 → 模型 → 默认</span>
        </div>
      </div>
      <a-table
        :columns="columns"
        :data-source="flows"
        :loading="loading"
        :pagination="false"
        row-key="id"
        size="middle"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'scope'">
            <a-tag :color="scopeColor(record.scopeType)">{{ scopeLabel(record.scopeType) }}</a-tag>
            <span v-if="record.scopeType !== 'DEFAULT'" class="text-muted">{{ resolveScopeName(record) }}</span>
          </template>
          <template v-else-if="column.key === 'nodes'">
            <a-tag v-for="node in parseNodes(record.nodes)" :key="node.node" color="blue">
              {{ node.name || node.node }}（{{ node.mode === 'SIGN' ? '会签' : '或签' }}）
            </a-tag>
            <span v-if="!parseNodes(record.nodes).length" class="text-muted">未配置节点</span>
          </template>
          <template v-else-if="column.key === 'createdAt'">
            {{ formatTime(record.createdAt) }}
          </template>
          <template v-else-if="column.key === 'action'">
            <a-space>
              <a-button v-perm="'audit-flow:manage'" type="link" size="small" @click="openEdit(record)">
                编辑
              </a-button>
              <a-button v-perm="'audit-flow:manage'" type="link" size="small" danger @click="confirmRemove(record)">
                删除
              </a-button>
            </a-space>
          </template>
        </template>
        <template #emptyText>
          <a-empty description="暂无审核流程，请先新建" />
        </template>
      </a-table>
    </div>

    <a-modal
      v-model:open="modalOpen"
      :title="form.id ? '编辑审核流程' : '新建审核流程'"
      :confirm-loading="saving"
      width="760px"
      ok-text="保存"
      cancel-text="取消"
      @ok="submitForm"
    >
      <a-form ref="formRef" :model="form" layout="vertical">
        <a-row :gutter="12">
          <a-col :span="12">
            <a-form-item label="流程名称" name="name" :rules="[{ required: true, message: '请输入流程名称' }]">
              <a-input v-model:value="form.name" placeholder="如：新闻类内容审核流程" allow-clear />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="适用范围" name="scopeType" :rules="[{ required: true, message: '请选择适用范围' }]">
              <a-select v-model:value="form.scopeType" :options="scopeOptions" @change="handleScopeChange" />
            </a-form-item>
          </a-col>
        </a-row>

        <a-form-item
          v-if="form.scopeType === 'CATEGORY'"
          label="适用栏目"
          name="scopeId"
          :rules="[{ required: true, message: '请选择栏目' }]"
        >
          <a-select
            v-model:value="form.scopeId"
            show-search
            option-filter-prop="label"
            :options="categoryOptions"
            placeholder="请选择栏目"
          />
        </a-form-item>
        <a-form-item
          v-else-if="form.scopeType === 'MODEL'"
          label="适用模型"
          name="scopeId"
          :rules="[{ required: true, message: '请选择内容模型' }]"
        >
          <a-select
            v-model:value="form.scopeId"
            show-search
            option-filter-prop="label"
            :options="modelOptions"
            placeholder="请选择内容模型"
          />
        </a-form-item>

        <a-form-item label="审核节点" required>
          <div v-for="(node, index) in form.nodes" :key="index" class="node-block">
            <div class="node-header">
              <span>节点 {{ index + 1 }}</span>
              <a-button
                type="link"
                danger
                size="small"
                :disabled="form.nodes.length <= 1"
                @click="removeNode(index)"
              >
                删除
              </a-button>
            </div>
            <a-row :gutter="[8, 8]">
              <a-col :span="12">
                <a-input v-model:value="node.node" placeholder="节点标识，如 FIRST" />
              </a-col>
              <a-col :span="12">
                <a-input v-model:value="node.name" placeholder="节点名称，如 初审" />
              </a-col>
              <a-col :span="12">
                <a-select v-model:value="node.mode" :options="modeOptions" />
              </a-col>
              <a-col :span="12">
                <a-input-number v-model:value="node.timeoutHours" :min="1" :max="720" class="full-width" />
              </a-col>
              <a-col :span="24" class="node-approvers">
                <a-select
                  v-model:value="node.approvers"
                  mode="tags"
                  placeholder="审批人：ROLE:AUDITOR 或 USER:用户ID，回车确认"
                />
              </a-col>
            </a-row>
          </div>
          <a-button type="dashed" block @click="addNode">+ 添加节点</a-button>
          <div class="form-tip">会签（SIGN）需全部审批人通过，或签（OR）任一审批人通过即可；超时时间单位：小时。</div>
        </a-form-item>
      </a-form>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { Modal, message } from 'ant-design-vue';
import dayjs from 'dayjs';
import { createAuditFlow, deleteAuditFlow, fetchAuditFlows, updateAuditFlow } from '@/api/audit';
import { fetchCategoryTree, fetchModels } from '@/api/content';

/** 审核节点表单结构 */
interface FlowNodeForm {
  node: string;
  name: string;
  mode: string;
  approvers: string[];
  timeoutHours: number;
}

const loading = ref(false);
const saving = ref(false);
const modalOpen = ref(false);
const formRef = ref<any>(null);
const flows = ref<Array<Record<string, any>>>([]);
const categories = ref<Array<Record<string, any>>>([]);
const models = ref<Array<Record<string, any>>>([]);

/** 表格列定义 */
const columns: Array<Record<string, unknown>> = [
  { title: '流程名称', key: 'name', dataIndex: 'name', width: 220 },
  { title: '适用范围', key: 'scope', width: 240 },
  { title: '节点', key: 'nodes' },
  { title: '创建时间', key: 'createdAt', dataIndex: 'createdAt', width: 170 },
  { title: '操作', key: 'action', width: 150, fixed: 'right' },
];

/** 适用范围下拉 */
const scopeOptions = [
  { label: '默认流程', value: 'DEFAULT' },
  { label: '按栏目', value: 'CATEGORY' },
  { label: '按模型', value: 'MODEL' },
];

/** 节点模式下拉 */
const modeOptions = [
  { label: '会签（全部通过）', value: 'SIGN' },
  { label: '或签（一人通过）', value: 'OR' },
];

/** 流程表单 */
const form = reactive({
  id: '',
  name: '',
  scopeType: 'DEFAULT',
  scopeId: '',
  nodes: [] as FlowNodeForm[],
});

/** 栏目下拉选项 */
const categoryOptions = computed(() =>
  categories.value.map((item) => ({
    label: `${item.name}${item.siteId ? `（站点 ${item.siteId}）` : ''}`,
    value: item.id as string,
  })),
);

/** 模型下拉选项 */
const modelOptions = computed(() =>
  models.value.map((item) => ({ label: `${item.name}（${item.code}）`, value: item.id as string })),
);

/**
 * 加载审核流程列表。
 */
async function loadFlows() {
  loading.value = true;
  try {
    flows.value = (await fetchAuditFlows()) ?? [];
  } finally {
    loading.value = false;
  }
}

/**
 * 加载栏目与内容模型（用于适用范围选择）。
 */
async function loadOptions() {
  try {
    const [categoryList, modelList] = await Promise.all([fetchCategoryTree(), fetchModels()]);
    categories.value = categoryList ?? [];
    models.value = modelList ?? [];
  } catch {
    // 无栏目/模型查看权限时降级为仅支持默认流程
    categories.value = [];
    models.value = [];
  }
}

/**
 * 解析流程节点 JSON 字符串。
 * @param raw 节点 JSON 文本
 */
function parseNodes(raw?: string): FlowNodeForm[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item: Record<string, any>) => ({
      node: String(item.node ?? ''),
      name: String(item.name ?? ''),
      mode: item.mode === 'OR' ? 'OR' : 'SIGN',
      approvers: Array.isArray(item.approvers) ? item.approvers.map(String) : [],
      timeoutHours: Number(item.timeoutHours) > 0 ? Number(item.timeoutHours) : 24,
    }));
  } catch {
    return [];
  }
}

/**
 * 适用范围中文标签。
 * @param scopeType 适用范围类型
 */
function scopeLabel(scopeType?: string) {
  if (scopeType === 'CATEGORY') return '按栏目';
  if (scopeType === 'MODEL') return '按模型';
  return '默认';
}

/**
 * 适用范围标签颜色。
 * @param scopeType 适用范围类型
 */
function scopeColor(scopeType?: string) {
  if (scopeType === 'CATEGORY') return 'geekblue';
  if (scopeType === 'MODEL') return 'purple';
  return 'default';
}

/**
 * 解析适用范围对应的栏目/模型名称。
 * @param record 流程记录
 */
function resolveScopeName(record: Record<string, any>) {
  if (record.scopeType === 'CATEGORY') {
    const category = categories.value.find((item) => item.id === record.scopeId);
    return category ? category.name : record.scopeId || '未知栏目';
  }
  if (record.scopeType === 'MODEL') {
    const model = models.value.find((item) => item.id === record.scopeId);
    return model ? model.name : record.scopeId || '未知模型';
  }
  return '';
}

/**
 * 格式化时间。
 * @param value 时间字符串
 */
function formatTime(value?: string) {
  return value ? dayjs(value).format('YYYY-MM-DD HH:mm') : '-';
}

/** 切换适用范围时清空已选范围 */
function handleScopeChange() {
  form.scopeId = '';
}

/** 追加一个空审核节点 */
function addNode() {
  form.nodes.push({
    node: `NODE${form.nodes.length + 1}`,
    name: '',
    mode: 'SIGN',
    approvers: [],
    timeoutHours: 24,
  });
}

/**
 * 删除指定位置的节点。
 * @param index 节点下标
 */
function removeNode(index: number) {
  form.nodes.splice(index, 1);
}

/** 打开新建弹窗 */
function openCreate() {
  form.id = '';
  form.name = '';
  form.scopeType = 'DEFAULT';
  form.scopeId = '';
  form.nodes = [{ node: 'FIRST', name: '初审', mode: 'SIGN', approvers: [], timeoutHours: 24 }];
  modalOpen.value = true;
}

/**
 * 打开编辑弹窗并回填数据。
 * @param record 流程记录
 */
function openEdit(record: Record<string, any>) {
  form.id = String(record.id ?? '');
  form.name = String(record.name ?? '');
  form.scopeType = String(record.scopeType ?? 'DEFAULT');
  form.scopeId = record.scopeId ? String(record.scopeId) : '';
  form.nodes = parseNodes(record.nodes);
  if (!form.nodes.length) addNode();
  modalOpen.value = true;
}

/** 提交流程表单 */
async function submitForm() {
  try {
    await formRef.value?.validate();
  } catch {
    return;
  }
  if (!form.nodes.length) {
    message.warning('请至少配置一个审核节点');
    return;
  }
  for (const node of form.nodes) {
    if (!node.node.trim()) {
      message.warning('请填写节点标识');
      return;
    }
    if (!node.approvers.length) {
      message.warning(`节点「${node.name || node.node}」请至少配置一个审批人`);
      return;
    }
  }
  const payload: Record<string, unknown> = {
    name: form.name.trim(),
    scopeType: form.scopeType,
    scopeId: form.scopeType === 'DEFAULT' ? undefined : form.scopeId || undefined,
    nodes: form.nodes.map((node) => ({
      node: node.node.trim(),
      name: node.name.trim() || undefined,
      mode: node.mode,
      approvers: node.approvers,
      timeoutHours: node.timeoutHours,
    })),
  };
  saving.value = true;
  try {
    if (form.id) {
      await updateAuditFlow(form.id, payload);
      message.success('流程已更新');
    } else {
      await createAuditFlow(payload);
      message.success('流程已创建');
    }
    modalOpen.value = false;
    await loadFlows();
  } finally {
    saving.value = false;
  }
}

/**
 * 删除流程（二次确认）。
 * @param record 流程记录
 */
function confirmRemove(record: Record<string, any>) {
  Modal.confirm({
    title: '确认删除该审核流程？',
    content: `流程「${record.name}」删除后不可恢复。`,
    okText: '删除',
    okType: 'danger',
    cancelText: '取消',
    async onOk() {
      await deleteAuditFlow(String(record.id));
      message.success('已删除');
      await loadFlows();
    },
  });
}

onMounted(async () => {
  await Promise.all([loadFlows(), loadOptions()]);
});
</script>

<style scoped>
.node-block {
  padding: 12px;
  margin-bottom: 12px;
  border: 1px dashed #d9d9d9;
  border-radius: 6px;
  background: #fafafa;
}
.node-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
  font-weight: 500;
}
.node-approvers {
  margin-top: 8px;
}
</style>
