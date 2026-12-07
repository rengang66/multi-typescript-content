<template>
  <div class="page-container media-page">
    <!-- 顶部媒体用量统计 -->
    <a-row :gutter="[12, 12]">
      <a-col v-for="card in statCards" :key="card.key" :xs="12" :md="6">
        <a-card size="small">
          <a-statistic :title="card.title" :value="card.value" />
        </a-card>
      </a-col>
    </a-row>

    <a-card :bordered="false" class="page-card media-body">
      <div class="table-toolbar">
        <div class="toolbar-left">
          <a-space wrap>
            <a-upload
              v-perm="'media:upload'"
              multiple
              :show-upload-list="false"
              :accept="acceptAttr"
              :custom-request="handleUpload"
            >
              <a-button type="primary" :loading="uploading > 0">
                <UploadOutlined />
                上传文件
              </a-button>
            </a-upload>
            <a-button :loading="loading" @click="loadAll">
              <ReloadOutlined />
              刷新
            </a-button>
            <span v-if="uploading > 0" class="form-tip">正在上传 {{ uploading }} 个文件…</span>
          </a-space>
        </div>
        <div class="toolbar-right">
          <a-space wrap>
            <a-select
              v-model:value="query.type"
              class="media-filter"
              placeholder="全部类型"
              allow-clear
              :options="typeOptions"
              @change="handleSearch"
            />
            <a-input-search
              v-model:value="query.keyword"
              class="media-search"
              placeholder="搜索名称或地址"
              allow-clear
              @search="handleSearch"
            />
          </a-space>
        </div>
      </div>

      <a-spin :spinning="loading">
        <a-empty v-if="!list.length" description="暂无媒体文件，点击右上角按钮上传" />
        <a-row v-else :gutter="[12, 12]">
          <a-col v-for="item in list" :key="item.id" :xs="12" :sm="8" :md="6" :lg="4">
            <a-card size="small" hoverable class="media-card">
              <div class="media-thumb" @click="openRefs(item)">
                <img v-if="item.type === 'IMAGE' && item.url" :src="item.url" :alt="item.name" />
                <component :is="typeIcon(item.type)" v-else class="media-icon" />
              </div>
              <div class="media-name" :title="item.name">{{ item.name }}</div>
              <div class="media-meta text-muted">{{ typeLabel(item.type) }} · {{ formatSize(item.size) }}</div>
              <div class="media-actions">
                <a @click="openEdit(item)">编辑</a>
                <a @click="openRefs(item)">引用</a>
                <a v-perm="'media:delete'" class="danger-link" @click="handleDelete(item)">删除</a>
              </div>
            </a-card>
          </a-col>
        </a-row>
      </a-spin>

      <div class="media-pager">
        <a-pagination
          :current="query.page"
          :page-size="query.pageSize"
          :total="total"
          :page-size-options="['12', '24', '48', '96']"
          show-size-changer
          show-quick-jumper
          :show-total="showTotal"
          @change="handlePageChange"
        />
      </div>
    </a-card>

    <!-- 编辑媒体信息 -->
    <a-modal
      v-model:open="editOpen"
      title="编辑媒体信息"
      :confirm-loading="saving"
      destroy-on-close
      @ok="submitEdit"
    >
      <a-form ref="editFormRef" :model="editForm" :rules="editRules" layout="vertical">
        <a-form-item label="名称" name="name">
          <a-input v-model:value="editForm.name" :maxlength="200" placeholder="请输入媒体名称" />
        </a-form-item>
        <a-form-item label="文件夹" name="folder">
          <a-input v-model:value="editForm.folder" placeholder="例如 content/2026-12" />
        </a-form-item>
        <a-form-item label="标签" name="tags">
          <a-select
            v-model:value="editForm.tags"
            mode="tags"
            placeholder="输入后回车添加标签，最多 20 个"
            :token-separators="[',']"
          />
        </a-form-item>
        <a-form-item label="版权信息" name="copyright">
          <a-input v-model:value="editForm.copyright" placeholder="例如 © 2026 内容管理系统" />
        </a-form-item>
      </a-form>
    </a-modal>

    <!-- 引用详情 -->
    <a-modal v-model:open="refsOpen" title="媒体引用详情" :footer="null" width="720px">
      <a-spin :spinning="refsLoading">
        <a-empty v-if="!refs.length" description="暂无引用记录，可安全删除" />
        <a-table
          v-else
          :columns="refColumns"
          :data-source="refs"
          :pagination="false"
          row-key="id"
          size="small"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.dataIndex === 'createdAt'">
              {{ formatTime(record.createdAt) }}
            </template>
            <template v-else-if="column.dataIndex === 'refType'">
              <a-tag color="blue">{{ record.refType === 'CONTENT' ? '内容正文' : record.refType }}</a-tag>
            </template>
          </template>
        </a-table>
      </a-spin>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import type { FormInstance } from 'ant-design-vue';
import { message, Modal } from 'ant-design-vue';
import {
  CustomerServiceOutlined,
  FileTextOutlined,
  PictureOutlined,
  ReloadOutlined,
  UploadOutlined,
  VideoCameraOutlined,
} from '@ant-design/icons-vue';
import dayjs from 'dayjs';
import { deleteMedia, fetchMediaList, fetchMediaRefs, fetchMediaStats, updateMedia, uploadMedia } from '@/api/media';

/** 单条媒体记录 */
interface MediaRecord {
  id: string;
  name: string;
  type: string;
  url: string;
  size: number;
  mimeType?: string | null;
  folder?: string | null;
  tags?: string[];
  copyright?: string | null;
  createdAt?: string;
  [key: string]: any;
}

/** 媒体类型下拉选项 */
const typeOptions = [
  { value: 'IMAGE', label: '图片' },
  { value: 'VIDEO', label: '视频' },
  { value: 'AUDIO', label: '音频' },
  { value: 'DOC', label: '文档' },
];

/** 媒体类型中文映射 */
const TYPE_LABELS: Record<string, string> = {
  IMAGE: '图片',
  VIDEO: '视频',
  AUDIO: '音频',
  DOC: '文档',
};

/** 上传允许的文件后缀 */
const acceptAttr = 'image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.zip';

/** 列表查询条件 */
const query = reactive<{ page: number; pageSize: number; type?: string; keyword?: string }>({
  page: 1,
  pageSize: 24,
  type: undefined,
  keyword: undefined,
});

const list = ref<MediaRecord[]>([]);
const total = ref(0);
const loading = ref(false);
const uploading = ref(0);
const stats = ref<Record<string, any>>({});

const editOpen = ref(false);
const saving = ref(false);
const editFormRef = ref<FormInstance>();
const editForm = reactive<{ id: string; name: string; folder: string; tags: string[]; copyright: string }>({
  id: '',
  name: '',
  folder: '',
  tags: [],
  copyright: '',
});

/** 编辑表单校验规则 */
const editRules: Record<string, any> = {
  name: [{ required: true, message: '请输入媒体名称', trigger: 'blur' }],
};

const refsOpen = ref(false);
const refsLoading = ref(false);
const refs = ref<Array<Record<string, any>>>([]);

/** 引用列表表格列 */
const refColumns: Array<Record<string, any>> = [
  { title: '引用类型', dataIndex: 'refType', key: 'refType', width: 120 },
  { title: '引用对象 id', dataIndex: 'refId', key: 'refId' },
  { title: '引用时间', dataIndex: 'createdAt', key: 'createdAt', width: 180 },
];

/** 顶部统计卡片数据 */
const statCards = computed(() => {
  const data = stats.value ?? {};
  const totalInfo = data.total ?? { count: 0, size: 0 };
  const byType = (data.byType ?? []) as Array<{ type: string; count: number; size: number }>;
  const countOf = (type: string) => Number(byType.find((item) => item.type === type)?.count ?? 0);
  return [
    { key: 'total', title: '文件总数', value: totalInfo.count ?? 0 },
    { key: 'image', title: '图片数量', value: countOf('IMAGE') },
    { key: 'video', title: '视频数量', value: countOf('VIDEO') },
    { key: 'size', title: '占用空间', value: formatSize(totalInfo.size ?? 0) },
  ];
});

/**
 * 字节数格式化为可读容量。
 * @param bytes 字节数
 */
function formatSize(bytes?: number): string {
  const size = Number(bytes ?? 0);
  if (!size) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = size;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }
  return `${index === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[index]}`;
}

/**
 * 时间格式化。
 * @param value 时间值
 */
function formatTime(value?: string): string {
  return value ? dayjs(value).format('YYYY-MM-DD HH:mm') : '-';
}

/**
 * 媒体类型转中文名称。
 * @param type 媒体类型
 */
function typeLabel(type: string): string {
  return TYPE_LABELS[type] ?? type ?? '未知';
}

/**
 * 媒体类型对应缩略图占位图标。
 * @param type 媒体类型
 */
function typeIcon(type: string) {
  if (type === 'VIDEO') return VideoCameraOutlined;
  if (type === 'AUDIO') return CustomerServiceOutlined;
  if (type === 'DOC') return FileTextOutlined;
  return PictureOutlined;
}

/** 加载媒体列表 */
async function loadList() {
  loading.value = true;
  try {
    const result = await fetchMediaList({
      page: query.page,
      pageSize: query.pageSize,
      type: query.type || undefined,
      keyword: query.keyword?.trim() || undefined,
    });
    list.value = (result?.list ?? []) as MediaRecord[];
    total.value = Number(result?.total ?? 0);
  } catch {
    list.value = [];
    total.value = 0;
  } finally {
    loading.value = false;
  }
}

/** 加载媒体用量统计 */
async function loadStats() {
  try {
    stats.value = (await fetchMediaStats()) ?? {};
  } catch {
    stats.value = {};
  }
}

/** 同时刷新列表与统计 */
async function loadAll() {
  await Promise.all([loadList(), loadStats()]);
}

/**
 * 分页总数文案。
 * @param value 总数
 */
function showTotal(value: number): string {
  return `共 ${value} 个文件`;
}

/**
 * 筛选条件变化后回到首页查询。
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

/**
 * 自定义上传：逐个文件调用媒体上传接口，全部完成后统一刷新。
 * @param options a-upload 上传参数
 */
async function handleUpload(options: any) {
  const file = options.file as File;
  uploading.value += 1;
  try {
    const result = await uploadMedia(file);
    options.onSuccess?.(result);
    message.success(`${file.name} 上传成功`);
  } catch (error) {
    options.onError?.(error as Error);
  } finally {
    uploading.value -= 1;
    if (uploading.value === 0) await loadAll();
  }
}

/**
 * 打开编辑弹窗。
 * @param item 媒体记录
 */
function openEdit(item: MediaRecord) {
  editForm.id = item.id;
  editForm.name = item.name ?? '';
  editForm.folder = item.folder ?? '';
  editForm.tags = Array.isArray(item.tags) ? [...item.tags] : [];
  editForm.copyright = item.copyright ?? '';
  editOpen.value = true;
}

/** 提交媒体信息修改 */
async function submitEdit() {
  try {
    await editFormRef.value?.validate();
  } catch {
    return;
  }
  if (editForm.tags.length > 20) {
    message.warning('标签数量不能超过 20 个');
    return;
  }
  saving.value = true;
  try {
    await updateMedia(editForm.id, {
      name: editForm.name.trim(),
      folder: editForm.folder.trim(),
      tags: editForm.tags,
      copyright: editForm.copyright.trim(),
    });
    message.success('保存成功');
    editOpen.value = false;
    await loadList();
  } finally {
    saving.value = false;
  }
}

/**
 * 打开引用详情弹窗。
 * @param item 媒体记录
 */
async function openRefs(item: MediaRecord) {
  refsOpen.value = true;
  refsLoading.value = true;
  refs.value = [];
  try {
    const result: any = await fetchMediaRefs(item.id);
    refs.value = Array.isArray(result) ? result : result?.list ?? [];
  } catch {
    refs.value = [];
  } finally {
    refsLoading.value = false;
  }
}

/**
 * 删除媒体：存在引用时后端返回 409，给出明确提示。
 * @param item 媒体记录
 */
function handleDelete(item: MediaRecord) {
  Modal.confirm({
    title: '确认删除该媒体？',
    content: `删除后不可恢复：${item.name}`,
    okText: '删除',
    okType: 'danger',
    cancelText: '取消',
    onOk: async () => {
      try {
        await deleteMedia(item.id);
        message.success('删除成功');
        await loadAll();
      } catch (error) {
        // 请求层已提示后端错误信息，这里对被引用（409）场景补充弹窗说明
        const text = (error as Error).message ?? '';
        if (text.includes('引用')) {
          Modal.warning({ title: '无法删除', content: text });
        }
      }
    },
  });
}

onMounted(loadAll);
</script>

<style scoped>
.media-body {
  margin-top: 12px;
}
.media-filter {
  width: 130px;
}
.media-search {
  width: 220px;
}
.media-card :deep(.ant-card-body) {
  padding: 10px;
}
.media-thumb {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 110px;
  overflow: hidden;
  background: #fafafa;
  border-radius: 6px;
  cursor: pointer;
}
.media-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.media-icon {
  font-size: 34px;
  color: rgba(0, 0, 0, 0.35);
}
.media-name {
  margin-top: 8px;
  font-size: 13px;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.media-meta {
  font-size: 12px;
  margin-bottom: 6px;
}
.media-actions {
  display: flex;
  gap: 12px;
  font-size: 12px;
}
.danger-link {
  color: #cf1322;
}
.media-pager {
  margin-top: 16px;
  text-align: right;
}
</style>
