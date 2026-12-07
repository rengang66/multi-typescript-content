<template>
  <div class="page-container">
    <div class="page-card">
      <div class="table-toolbar">
        <div class="toolbar-left">
          <a-button v-perm="'site:manage'" type="primary" @click="openCreate">新建站点</a-button>
          <a-button :loading="loading" @click="load">刷新</a-button>
        </div>
        <div class="toolbar-right">
          <span class="form-tip">共 {{ sites.length }} 个站点</span>
        </div>
      </div>
      <a-table
        :columns="columns"
        :data-source="sites"
        :loading="loading"
        :pagination="false"
        row-key="id"
        size="middle"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'status'">
            <StatusTag :status="record.status" />
          </template>
          <template v-else-if="column.key === 'categoryCount'">
            <a-tag color="blue">{{ record.categoryCount ?? 0 }} 个栏目</a-tag>
          </template>
          <template v-else-if="column.key === 'domain'">
            {{ record.domain || '-' }}
          </template>
          <template v-else-if="column.key === 'createdAt'">
            {{ formatTime(record.createdAt) }}
          </template>
          <template v-else-if="column.key === 'action'">
            <a-space>
              <a-button v-perm="'site:manage'" type="link" size="small" @click="openEdit(record)">编辑</a-button>
              <a-button v-perm="'site:manage'" type="link" size="small" danger @click="confirmRemove(record)">
                删除
              </a-button>
            </a-space>
          </template>
        </template>
        <template #emptyText>
          <a-empty description="暂无站点，请先新建" />
        </template>
      </a-table>
    </div>

    <a-modal
      v-model:open="modalOpen"
      :title="form.id ? '编辑站点' : '新建站点'"
      :confirm-loading="saving"
      ok-text="保存"
      cancel-text="取消"
      @ok="submitForm"
    >
      <a-form ref="formRef" :model="form" layout="vertical">
        <a-form-item label="站点名称" name="name" :rules="[{ required: true, message: '请输入站点名称' }]">
          <a-input v-model:value="form.name" :maxlength="32" placeholder="2-32 个字符" allow-clear />
        </a-form-item>
        <a-form-item label="站点编码" name="code" :rules="codeRules">
          <a-input v-model:value="form.code" :maxlength="32" :disabled="Boolean(form.id)" placeholder="唯一编码，如 main-site" allow-clear />
        </a-form-item>
        <a-form-item label="绑定域名" name="domain">
          <a-input v-model:value="form.domain" placeholder="如 www.example.com" allow-clear />
        </a-form-item>
        <a-form-item label="状态" name="status" :rules="[{ required: true, message: '请选择状态' }]">
          <a-select v-model:value="form.status" :options="statusOptions" />
        </a-form-item>
      </a-form>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { Modal, message } from 'ant-design-vue';
import dayjs from 'dayjs';
import StatusTag from '@/components/StatusTag.vue';
import { createSite, deleteSite, fetchSites, updateSite } from '@/api/site';

const loading = ref(false);
const saving = ref(false);
const modalOpen = ref(false);
const formRef = ref<any>(null);
const sites = ref<Array<Record<string, any>>>([]);

/** 站点表单 */
const form = reactive({ id: '', name: '', code: '', domain: '', status: 'ACTIVE' });

/** 状态下拉 */
const statusOptions = [
  { label: '启用', value: 'ACTIVE' },
  { label: '停用', value: 'DISABLED' },
];

/** 表格列定义 */
const columns: Array<Record<string, unknown>> = [
  { title: '站点名称', key: 'name', dataIndex: 'name', width: 200 },
  { title: '站点编码', key: 'code', dataIndex: 'code', width: 160 },
  { title: '绑定域名', key: 'domain', dataIndex: 'domain', width: 200 },
  { title: '状态', key: 'status', dataIndex: 'status', width: 110 },
  { title: '栏目数', key: 'categoryCount', width: 120 },
  { title: '创建时间', key: 'createdAt', width: 170 },
  { title: '操作', key: 'action', width: 140, fixed: 'right' },
];

/** 站点编码校验规则 */
const codeRules = computed(() =>
  form.id
    ? []
    : [
        { required: true, message: '请输入站点编码' },
        { min: 2, max: 32, message: '站点编码长度需在 2-32 个字符之间' },
      ],
);

/**
 * 加载站点列表。
 */
async function load() {
  loading.value = true;
  try {
    sites.value = (await fetchSites()) ?? [];
  } finally {
    loading.value = false;
  }
}

/**
 * 格式化时间。
 * @param value 时间字符串
 */
function formatTime(value?: string) {
  return value ? dayjs(value).format('YYYY-MM-DD HH:mm') : '-';
}

/** 打开新建弹窗 */
function openCreate() {
  form.id = '';
  form.name = '';
  form.code = '';
  form.domain = '';
  form.status = 'ACTIVE';
  modalOpen.value = true;
}

/**
 * 打开编辑弹窗并回填站点信息。
 * @param record 站点记录
 */
function openEdit(record: Record<string, any>) {
  form.id = String(record.id ?? '');
  form.name = String(record.name ?? '');
  form.code = String(record.code ?? '');
  form.domain = String(record.domain ?? '');
  form.status = String(record.status ?? 'ACTIVE');
  modalOpen.value = true;
}

/** 提交站点表单 */
async function submitForm() {
  try {
    await formRef.value?.validate();
  } catch {
    return;
  }
  saving.value = true;
  try {
    if (form.id) {
      await updateSite(form.id, {
        name: form.name.trim(),
        domain: form.domain.trim() || undefined,
        status: form.status,
      });
      message.success('站点已更新');
    } else {
      await createSite({
        name: form.name.trim(),
        code: form.code.trim(),
        domain: form.domain.trim() || undefined,
        status: form.status,
      });
      message.success('站点已创建');
    }
    modalOpen.value = false;
    await load();
  } finally {
    saving.value = false;
  }
}

/**
 * 删除站点（存在栏目时后端会拒绝）。
 * @param record 站点记录
 */
function confirmRemove(record: Record<string, any>) {
  Modal.confirm({
    title: '确认删除该站点？',
    content: `站点「${record.name}」下若存在栏目将无法删除。`,
    okText: '删除',
    okType: 'danger',
    cancelText: '取消',
    async onOk() {
      await deleteSite(String(record.id));
      message.success('已删除');
      await load();
    },
  });
}

onMounted(load);
</script>

<style scoped>
.table-toolbar {
  align-items: center;
}
</style>
