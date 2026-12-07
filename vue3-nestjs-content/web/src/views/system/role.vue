<template>
  <div class="page-container">
    <a-card :bordered="false" class="page-card">
      <div class="table-toolbar">
        <div class="toolbar-left">
          <a-space wrap>
            <a-button v-perm="'role:manage'" type="primary" @click="openCreate">
              <PlusOutlined />
              新增角色
            </a-button>
            <a-button :loading="loading" @click="loadRoles">
              <ReloadOutlined />
              刷新
            </a-button>
          </a-space>
        </div>
        <div class="toolbar-right text-muted">共 {{ list.length }} 个角色</div>
      </div>

      <a-table :columns="columns" :data-source="list" :loading="loading" :pagination="false" row-key="id" size="middle">
        <template #emptyText>
          <a-empty description="暂无角色，点击「新增角色」创建" />
        </template>
        <template #bodyCell="{ column, record }">
          <template v-if="column.dataIndex === 'name'">
            <span class="role-name">{{ record.name }}</span>
          </template>
          <template v-else-if="column.dataIndex === 'code'">
            <a-tag>{{ record.code }}</a-tag>
          </template>
          <template v-else-if="column.dataIndex === 'dataScope'">
            <a-tag color="blue">{{ dataScopeLabel(record.dataScope) }}</a-tag>
          </template>
          <template v-else-if="column.dataIndex === 'userCount'">
            {{ record.userCount ?? 0 }}
          </template>
          <template v-else-if="column.dataIndex === 'description'">
            <span class="text-muted">{{ record.description || '-' }}</span>
          </template>
          <template v-else-if="column.dataIndex === 'action'">
            <a-space>
              <a v-perm="'role:manage'" @click="openEdit(record)">编辑</a>
              <a v-perm="'role:manage'" @click="openPermission(record)">分配权限</a>
              <a v-perm="'role:manage'" class="danger-link" @click="handleDelete(record)">删除</a>
            </a-space>
          </template>
        </template>
      </a-table>
    </a-card>

    <!-- 新增/编辑角色 -->
    <a-modal
      v-model:open="formOpen"
      :title="form.id ? '编辑角色' : '新增角色'"
      :confirm-loading="saving"
      destroy-on-close
      @ok="submitForm"
    >
      <a-form ref="formRef" :model="form" :rules="rules" layout="vertical">
        <a-form-item label="角色名称" name="name">
          <a-input v-model:value="form.name" :maxlength="32" placeholder="2-32 个字符" />
        </a-form-item>
        <a-form-item label="角色编码" name="code">
          <a-input v-model:value="form.code" :disabled="Boolean(form.id)" :maxlength="32" placeholder="例如 EDITOR" />
        </a-form-item>
        <a-form-item label="数据范围" name="dataScope">
          <a-select v-model:value="form.dataScope" :options="dataScopeOptions" placeholder="请选择数据范围" />
        </a-form-item>
        <a-form-item label="角色说明" name="description">
          <a-textarea v-model:value="form.description" :rows="3" :maxlength="200" placeholder="请输入角色说明" />
        </a-form-item>
      </a-form>
    </a-modal>

    <!-- 权限分配 -->
    <a-modal
      v-model:open="permissionOpen"
      :title="`权限分配 - ${currentRole?.name ?? ''}`"
      :confirm-loading="assigning"
      width="640px"
      destroy-on-close
      @ok="submitPermission"
    >
      <a-spin :spinning="permissionLoading">
        <a-space class="permission-tools">
          <a-button size="small" @click="toggleAll(true)">全选</a-button>
          <a-button size="small" @click="toggleAll(false)">清空</a-button>
          <span class="form-tip">已选 {{ checkedKeys.length }} 项</span>
        </a-space>
        <a-empty v-if="!permissionTree.length" description="暂无可分配权限" />
        <a-tree
          v-else
          checkable
          default-expand-all
          :tree-data="permissionTree"
          :checked-keys="checkedKeys"
          :selectable="false"
          @check="handleCheck"
        />
      </a-spin>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import type { FormInstance } from 'ant-design-vue';
import { message, Modal } from 'ant-design-vue';
import { PlusOutlined, ReloadOutlined } from '@ant-design/icons-vue';
import { assignRolePermissions, createRole, deleteRole, fetchRoles, updateRole } from '@/api/auth';
import { fetchPermissions } from '@/api/system';

/** 角色记录 */
interface RoleRecord {
  id: string;
  name: string;
  code: string;
  dataScope?: string;
  description?: string;
  userCount?: number;
  permissionIds?: string[];
  [key: string]: any;
}

/** 权限树节点 */
interface PermissionNode {
  id: string;
  name: string;
  code: string;
  children?: PermissionNode[];
  [key: string]: any;
}

/** 表格列定义 */
const columns: Array<Record<string, any>> = [
  { title: '角色名称', dataIndex: 'name', key: 'name', width: 180 },
  { title: '角色编码', dataIndex: 'code', key: 'code', width: 160 },
  { title: '数据范围', dataIndex: 'dataScope', key: 'dataScope', width: 140 },
  { title: '用户数', dataIndex: 'userCount', key: 'userCount', width: 100 },
  { title: '角色说明', dataIndex: 'description', key: 'description' },
  { title: '操作', dataIndex: 'action', key: 'action', width: 200, fixed: 'right' },
];

/** 数据范围选项 */
const dataScopeOptions = [
  { value: 'ALL', label: '全部数据' },
  { value: 'SITE', label: '本站点数据' },
  { value: 'CATEGORY', label: '本栏目数据' },
  { value: 'SELF', label: '仅本人数据' },
];

/** 数据范围中文映射 */
const DATA_SCOPE_LABELS: Record<string, string> = {
  ALL: '全部数据',
  SITE: '本站点数据',
  CATEGORY: '本栏目数据',
  SELF: '仅本人数据',
};

const list = ref<RoleRecord[]>([]);
const loading = ref(false);

const formOpen = ref(false);
const saving = ref(false);
const formRef = ref<FormInstance>();
const form = reactive({ id: '', name: '', code: '', dataScope: 'SELF', description: '' });

/** 角色表单校验规则 */
const rules: Record<string, any> = {
  name: [
    { required: true, message: '请输入角色名称', trigger: 'blur' },
    { min: 2, max: 32, message: '角色名称长度需在 2-32 个字符之间', trigger: 'blur' },
  ],
  code: [
    { required: true, message: '请输入角色编码', trigger: 'blur' },
    { min: 2, max: 32, message: '角色编码长度需在 2-32 个字符之间', trigger: 'blur' },
  ],
  dataScope: [{ required: true, message: '请选择数据范围', trigger: 'change' }],
};

const permissionOpen = ref(false);
const permissionLoading = ref(false);
const assigning = ref(false);
const currentRole = ref<RoleRecord | null>(null);
const checkedKeys = ref<string[]>([]);

/** 原始权限树 */
const rawPermissionTree = ref<PermissionNode[]>([]);

/** 转换后的 a-tree 节点数据 */
const permissionTree = computed<Array<Record<string, any>>>(() => mapTree(rawPermissionTree.value));

/** 全部权限节点 id（含父节点） */
const allPermissionKeys = computed(() => flattenKeys(rawPermissionTree.value));

/**
 * 数据范围中文名称。
 * @param scope 数据范围值
 */
function dataScopeLabel(scope?: string): string {
  return DATA_SCOPE_LABELS[scope ?? ''] ?? scope ?? '-';
}

/**
 * 权限树转换为 a-tree 数据结构。
 * @param nodes 权限节点列表
 */
function mapTree(nodes: PermissionNode[]): Array<Record<string, any>> {
  return nodes.map((node) => ({
    title: `${node.name}（${node.code}）`,
    key: node.id,
    children: node.children?.length ? mapTree(node.children) : undefined,
  }));
}

/**
 * 递归收集权限节点 id。
 * @param nodes 权限节点列表
 */
function flattenKeys(nodes: PermissionNode[]): string[] {
  return nodes.reduce<string[]>((result, node) => {
    result.push(node.id);
    if (node.children?.length) result.push(...flattenKeys(node.children));
    return result;
  }, []);
}

/** 加载角色列表 */
async function loadRoles() {
  loading.value = true;
  try {
    const result = await fetchRoles();
    list.value = (Array.isArray(result) ? result : []) as RoleRecord[];
  } catch {
    list.value = [];
  } finally {
    loading.value = false;
  }
}

/** 打开新增角色弹窗 */
function openCreate() {
  form.id = '';
  form.name = '';
  form.code = '';
  form.dataScope = 'SELF';
  form.description = '';
  formOpen.value = true;
}

/**
 * 打开编辑角色弹窗。
 * @param record 角色记录
 */
function openEdit(record: RoleRecord) {
  form.id = record.id;
  form.name = record.name;
  form.code = record.code;
  form.dataScope = record.dataScope ?? 'SELF';
  form.description = record.description ?? '';
  formOpen.value = true;
}

/** 提交新增/编辑角色 */
async function submitForm() {
  try {
    await formRef.value?.validate();
  } catch {
    return;
  }
  saving.value = true;
  try {
    if (form.id) {
      await updateRole(form.id, {
        name: form.name.trim(),
        dataScope: form.dataScope,
        description: form.description.trim() || undefined,
      });
      message.success('角色已更新');
    } else {
      await createRole({
        name: form.name.trim(),
        code: form.code.trim().toUpperCase(),
        dataScope: form.dataScope,
        description: form.description.trim() || undefined,
      });
      message.success('角色已创建');
    }
    formOpen.value = false;
    await loadRoles();
  } finally {
    saving.value = false;
  }
}

/**
 * 打开权限分配弹窗。
 * @param record 角色记录
 */
async function openPermission(record: RoleRecord) {
  currentRole.value = record;
  checkedKeys.value = Array.isArray(record.permissionIds) ? [...record.permissionIds] : [];
  permissionOpen.value = true;
  permissionLoading.value = true;
  try {
    const result = await fetchPermissions();
    rawPermissionTree.value = (result?.tree ?? []) as PermissionNode[];
  } catch {
    rawPermissionTree.value = [];
  } finally {
    permissionLoading.value = false;
  }
}

/**
 * a-tree 勾选事件：保留全部已勾选节点（含父节点）。
 * @param keys 勾选的节点 key
 */
function handleCheck(keys: any) {
  checkedKeys.value = (Array.isArray(keys) ? keys : keys?.checked ?? []).map(String);
}

/**
 * 全选/清空权限。
 * @param checked 是否全选
 */
function toggleAll(checked: boolean) {
  checkedKeys.value = checked ? [...allPermissionKeys.value] : [];
}

/** 保存角色权限 */
async function submitPermission() {
  if (!currentRole.value) return;
  assigning.value = true;
  try {
    await assignRolePermissions(currentRole.value.id, checkedKeys.value);
    message.success('权限已保存');
    permissionOpen.value = false;
    await loadRoles();
  } finally {
    assigning.value = false;
  }
}

/**
 * 删除角色（内置角色与存在用户的角色后端会拒绝）。
 * @param record 角色记录
 */
function handleDelete(record: RoleRecord) {
  Modal.confirm({
    title: '确认删除该角色？',
    content: `角色下仍存在用户时无法删除：${record.name}`,
    okText: '删除',
    okType: 'danger',
    cancelText: '取消',
    onOk: async () => {
      await deleteRole(record.id);
      message.success('删除成功');
      await loadRoles();
    },
  });
}

onMounted(loadRoles);
</script>

<style scoped>
.role-name {
  font-weight: 500;
}
.danger-link {
  color: #cf1322;
}
.permission-tools {
  margin-bottom: 12px;
}
</style>
