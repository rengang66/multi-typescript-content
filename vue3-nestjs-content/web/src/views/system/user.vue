<template>
  <div class="page-container">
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
            <a-button v-perm="'user:manage'" type="primary" @click="openCreate">
              <PlusOutlined />
              新增用户
            </a-button>
            <a-button :loading="loading" @click="loadList">
              <ReloadOutlined />
              刷新
            </a-button>
          </a-space>
        </template>
        <template #search>
          <a-space wrap>
            <a-select
              v-model:value="query.status"
              placeholder="全部状态"
              allow-clear
              class="user-filter"
              :options="statusOptions"
              @change="handleSearch"
            />
            <a-select
              v-model:value="query.roleId"
              placeholder="全部角色"
              allow-clear
              show-search
              option-filter-prop="label"
              class="user-filter"
              :options="roleOptions"
              @change="handleSearch"
            />
            <a-input-search
              v-model:value="query.keyword"
              placeholder="搜索用户名/昵称/邮箱"
              allow-clear
              class="user-search"
              @search="handleSearch"
            />
          </a-space>
        </template>
        <template #bodyCell="{ column, record }">
          <template v-if="column.dataIndex === 'username'">
            <span class="user-name">{{ record.username }}</span>
          </template>
          <template v-else-if="column.dataIndex === 'roles'">
            <a-space wrap>
              <a-tag v-for="role in record.roles ?? []" :key="role.id" color="blue">{{ role.name }}</a-tag>
              <span v-if="!(record.roles ?? []).length" class="text-muted">未分配</span>
            </a-space>
          </template>
          <template v-else-if="column.dataIndex === 'status'">
            <StatusTag :status="record.status" />
          </template>
          <template v-else-if="column.dataIndex === 'createdAt'">
            {{ formatTime(record.createdAt) }}
          </template>
          <template v-else-if="column.dataIndex === 'action'">
            <a-space>
              <a v-perm="'user:manage'" @click="openEdit(record)">编辑</a>
              <a v-perm="'user:manage'" @click="openReset(record)">重置密码</a>
              <a v-perm="'user:manage'" class="danger-link" @click="handleDelete(record)">删除</a>
            </a-space>
          </template>
        </template>
      </ProTable>
    </a-card>

    <!-- 新增/编辑用户 -->
    <a-modal
      v-model:open="formOpen"
      :title="form.id ? '编辑用户' : '新增用户'"
      :confirm-loading="saving"
      destroy-on-close
      width="600px"
      @ok="submitForm"
    >
      <a-form ref="formRef" :model="form" :rules="rules" layout="vertical">
        <a-row :gutter="16">
          <a-col :span="12">
            <a-form-item label="用户名" name="username">
              <a-input v-model:value="form.username" :disabled="Boolean(form.id)" placeholder="3-32 个字符" />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item v-if="!form.id" label="初始密码" name="password">
              <a-input-password v-model:value="form.password" placeholder="至少 6 位" />
            </a-form-item>
            <a-form-item v-else label="昵称" name="nickname">
              <a-input v-model:value="form.nickname" placeholder="请输入昵称" />
            </a-form-item>
          </a-col>
          <a-col v-if="!form.id" :span="12">
            <a-form-item label="昵称" name="nickname">
              <a-input v-model:value="form.nickname" placeholder="不填写则使用用户名" />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="邮箱" name="email">
              <a-input v-model:value="form.email" placeholder="name@example.com" />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="手机号" name="phone">
              <a-input v-model:value="form.phone" placeholder="请输入手机号" />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="状态" name="status">
              <a-select v-model:value="form.status" :options="statusOptions" placeholder="请选择状态" />
            </a-form-item>
          </a-col>
          <a-col :span="24">
            <a-form-item label="角色" name="roleIds">
              <a-select
                v-model:value="form.roleIds"
                mode="multiple"
                placeholder="请选择角色（可多选）"
                show-search
                option-filter-prop="label"
                :options="roleOptions"
              />
            </a-form-item>
          </a-col>
        </a-row>
      </a-form>
    </a-modal>

    <!-- 重置密码 -->
    <a-modal
      v-model:open="resetOpen"
      title="重置密码"
      :confirm-loading="resetting"
      destroy-on-close
      @ok="submitReset"
    >
      <a-alert
        type="warning"
        show-icon
        :message="`正在重置用户「${resetTarget?.username ?? ''}」的密码，重置后该账号将自动解锁。`"
        class="reset-tip"
      />
      <a-form ref="resetFormRef" :model="resetForm" :rules="resetRules" layout="vertical">
        <a-form-item label="新密码" name="password">
          <a-input-password v-model:value="resetForm.password" placeholder="至少 6 位" />
        </a-form-item>
        <a-form-item label="确认新密码" name="confirm">
          <a-input-password v-model:value="resetForm.confirm" placeholder="请再次输入新密码" />
        </a-form-item>
      </a-form>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import type { FormInstance } from 'ant-design-vue';
import { message, Modal } from 'ant-design-vue';
import { PlusOutlined, ReloadOutlined } from '@ant-design/icons-vue';
import dayjs from 'dayjs';
import ProTable from '@/components/ProTable.vue';
import StatusTag from '@/components/StatusTag.vue';
import { useAuthStore } from '@/stores/auth';
import { createUser, deleteUser, fetchRoles, fetchUsers, resetUserPassword, updateUser } from '@/api/auth';

/** 用户记录 */
interface UserRecord {
  id: string;
  username: string;
  nickname?: string;
  email?: string;
  phone?: string;
  status?: string;
  roles?: Array<{ id: string; code: string; name: string }>;
  createdAt?: string;
  [key: string]: any;
}

/** 表格列定义 */
const columns: Array<Record<string, any>> = [
  { title: '用户名', dataIndex: 'username', key: 'username', width: 160 },
  { title: '昵称', dataIndex: 'nickname', key: 'nickname', width: 140 },
  { title: '邮箱', dataIndex: 'email', key: 'email', width: 200 },
  { title: '手机号', dataIndex: 'phone', key: 'phone', width: 140 },
  { title: '角色', dataIndex: 'roles', key: 'roles', width: 220 },
  { title: '状态', dataIndex: 'status', key: 'status', width: 100 },
  { title: '创建时间', dataIndex: 'createdAt', key: 'createdAt', width: 180 },
  { title: '操作', dataIndex: 'action', key: 'action', width: 200, fixed: 'right' },
];

/** 状态选项 */
const statusOptions = [
  { value: 'ACTIVE', label: '启用' },
  { value: 'DISABLED', label: '停用' },
  { value: 'LOCKED', label: '锁定' },
];

const query = reactive<{ page: number; pageSize: number; keyword?: string; status?: string; roleId?: string }>({
  page: 1,
  pageSize: 10,
  keyword: undefined,
  status: undefined,
  roleId: undefined,
});

const auth = useAuthStore();

const list = ref<UserRecord[]>([]);
const total = ref(0);
const loading = ref(false);
const roleOptions = ref<Array<{ value: string; label: string }>>([]);

const formOpen = ref(false);
const saving = ref(false);
const formRef = ref<FormInstance>();
const form = reactive({
  id: '',
  username: '',
  password: '',
  nickname: '',
  email: '',
  phone: '',
  status: 'ACTIVE',
  roleIds: [] as string[],
});

/** 用户表单校验规则 */
const rules: Record<string, any> = {
  username: [
    { required: true, message: '请输入用户名', trigger: 'blur' },
    { min: 3, max: 32, message: '用户名长度需在 3-32 个字符之间', trigger: 'blur' },
  ],
  password: [
    { required: true, message: '请输入初始密码', trigger: 'blur' },
    { min: 6, message: '密码至少 6 位', trigger: 'blur' },
  ],
  nickname: [{ max: 50, message: '昵称不能超过 50 个字符', trigger: 'blur' }],
  email: [{ type: 'email', message: '邮箱格式不正确', trigger: 'blur' }],
};

const resetOpen = ref(false);
const resetting = ref(false);
const resetFormRef = ref<FormInstance>();
const resetTarget = ref<UserRecord | null>(null);
const resetForm = reactive({ password: '', confirm: '' });

/** 重置密码校验规则 */
const resetRules: Record<string, any> = {
  password: [
    { required: true, message: '请输入新密码', trigger: 'blur' },
    { min: 6, message: '密码至少 6 位', trigger: 'blur' },
  ],
  confirm: [
    { required: true, message: '请再次输入新密码', trigger: 'blur' },
    {
      validator: (_rule: any, value: string) =>
        value === resetForm.password ? Promise.resolve() : Promise.reject(new Error('两次输入的密码不一致')),
      trigger: 'blur',
    },
  ],
};

/**
 * 时间格式化。
 * @param value 时间值
 */
function formatTime(value?: string): string {
  return value ? dayjs(value).format('YYYY-MM-DD HH:mm') : '-';
}

/** 加载用户列表 */
async function loadList() {
  loading.value = true;
  try {
    const result = await fetchUsers({
      page: query.page,
      pageSize: query.pageSize,
      keyword: query.keyword?.trim() || undefined,
      status: query.status || undefined,
      roleId: query.roleId || undefined,
    });
    list.value = (result?.list ?? []) as UserRecord[];
    total.value = Number(result?.total ?? 0);
  } catch {
    list.value = [];
    total.value = 0;
  } finally {
    loading.value = false;
  }
}

/** 加载角色下拉选项（无 role:view 权限时跳过，避免 403 提示） */
async function loadRoles() {
  if (!auth.hasPerm('role:view')) {
    roleOptions.value = [];
    return;
  }
  try {
    const result = await fetchRoles();
    roleOptions.value = (Array.isArray(result) ? result : []).map((item: Record<string, any>) => ({
      value: item.id,
      label: item.name,
    }));
  } catch {
    roleOptions.value = [];
  }
}

/** 筛选查询 */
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
  form.username = '';
  form.password = '';
  form.nickname = '';
  form.email = '';
  form.phone = '';
  form.status = 'ACTIVE';
  form.roleIds = [];
  formOpen.value = true;
}

/**
 * 打开编辑弹窗。
 * @param record 用户记录
 */
function openEdit(record: UserRecord) {
  form.id = record.id;
  form.username = record.username;
  form.password = '';
  form.nickname = record.nickname ?? '';
  form.email = record.email ?? '';
  form.phone = record.phone ?? '';
  form.status = record.status ?? 'ACTIVE';
  form.roleIds = (record.roles ?? []).map((role) => role.id);
  formOpen.value = true;
}

/** 提交新增/编辑用户 */
async function submitForm() {
  try {
    await formRef.value?.validate();
  } catch {
    return;
  }
  saving.value = true;
  try {
    if (form.id) {
      await updateUser(form.id, {
        nickname: form.nickname.trim(),
        email: form.email.trim() || undefined,
        phone: form.phone.trim() || undefined,
        status: form.status,
        roleIds: form.roleIds,
      });
      message.success('用户已更新');
    } else {
      await createUser({
        username: form.username.trim(),
        password: form.password,
        nickname: form.nickname.trim() || form.username.trim(),
        email: form.email.trim() || undefined,
        phone: form.phone.trim() || undefined,
        status: form.status,
        roleIds: form.roleIds,
      });
      message.success('用户已创建');
    }
    formOpen.value = false;
    await loadList();
  } finally {
    saving.value = false;
  }
}

/**
 * 打开重置密码弹窗。
 * @param record 用户记录
 */
function openReset(record: UserRecord) {
  resetTarget.value = record;
  resetForm.password = '';
  resetForm.confirm = '';
  resetOpen.value = true;
}

/** 提交重置密码 */
async function submitReset() {
  try {
    await resetFormRef.value?.validate();
  } catch {
    return;
  }
  if (!resetTarget.value) return;
  resetting.value = true;
  try {
    await resetUserPassword(resetTarget.value.id, resetForm.password);
    message.success('密码重置成功');
    resetOpen.value = false;
    await loadList();
  } finally {
    resetting.value = false;
  }
}

/**
 * 删除用户（软删）。
 * @param record 用户记录
 */
function handleDelete(record: UserRecord) {
  Modal.confirm({
    title: '确认删除该用户？',
    content: `删除后该账号将无法登录：${record.username}`,
    okText: '删除',
    okType: 'danger',
    cancelText: '取消',
    onOk: async () => {
      await deleteUser(record.id);
      message.success('删除成功');
      await loadList();
    },
  });
}

onMounted(async () => {
  await Promise.all([loadRoles(), loadList()]);
});
</script>

<style scoped>
.user-filter {
  width: 150px;
}
.user-search {
  width: 240px;
}
.user-name {
  font-weight: 500;
}
.danger-link {
  color: #cf1322;
}
.reset-tip {
  margin-bottom: 12px;
}
</style>
