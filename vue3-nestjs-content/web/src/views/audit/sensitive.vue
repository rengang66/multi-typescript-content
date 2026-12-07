<template>
  <div class="page-container">
    <div class="page-card">
      <ProTable
        :columns="columns"
        :data-source="list"
        :loading="loading"
        :total="total"
        :page="page"
        :page-size="pageSize"
        @page-change="handlePageChange"
      >
        <template #toolbar>
          <a-space>
            <a-button v-perm="'sensitive:manage'" type="primary" @click="openCreate">新增敏感词</a-button>
            <a-button v-perm="'sensitive:manage'" @click="openImport">批量导入</a-button>
            <a-button :loading="loading" @click="load">刷新</a-button>
          </a-space>
        </template>
        <template #search>
          <a-space>
            <a-select
              v-model:value="levelFilter"
              :options="levelFilterOptions"
              style="width: 140px"
              @change="handleSearch"
            />
            <a-input-search
              v-model:value="keyword"
              placeholder="搜索敏感词"
              allow-clear
              style="width: 220px"
              @search="handleSearch"
            />
          </a-space>
        </template>
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'word'">
            <span class="word-text">{{ record.word }}</span>
          </template>
          <template v-else-if="column.key === 'level'">
            <a-tag :color="record.level === 'HIGH' ? 'red' : 'orange'">
              {{ record.level === 'HIGH' ? '高危' : '普通' }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'category'">
            {{ record.category || '-' }}
          </template>
          <template v-else-if="column.key === 'action'">
            <a-space>
              <a-button v-perm="'sensitive:manage'" type="link" size="small" @click="openEdit(record)">
                编辑
              </a-button>
              <a-button v-perm="'sensitive:manage'" type="link" size="small" danger @click="confirmRemove(record)">
                删除
              </a-button>
            </a-space>
          </template>
        </template>
      </ProTable>
    </div>

    <div class="page-card check-panel">
      <div class="panel-title">文本检测</div>
      <a-textarea
        v-model:value="checkText"
        :rows="5"
        :maxlength="2000"
        show-count
        placeholder="粘贴待检测文本，检测命中敏感词并高亮展示"
      />
      <div class="panel-actions">
        <a-button type="primary" :loading="checking" @click="runCheck">开始检测</a-button>
        <a-button @click="resetCheck">清空</a-button>
      </div>
      <template v-if="checked">
        <a-alert
          v-if="!hits.length"
          type="success"
          show-icon
          message="未检测到敏感词"
          class="panel-alert"
        />
        <template v-else>
          <a-alert
            type="warning"
            show-icon
            :message="`命中 ${hits.length} 处敏感词，涉及 ${uniqueWords.length} 个词`"
            class="panel-alert"
          />
          <div class="highlight-box" v-html="highlightedHtml" />
          <div class="hit-list">
            <a-tag v-for="item in uniqueWords" :key="item.word" :color="item.level === 'HIGH' ? 'red' : 'orange'">
              {{ item.word }} · {{ item.count }} 次
            </a-tag>
          </div>
        </template>
      </template>
    </div>

    <a-modal
      v-model:open="modalOpen"
      :title="form.id ? '编辑敏感词' : '新增敏感词'"
      :confirm-loading="saving"
      ok-text="保存"
      cancel-text="取消"
      @ok="submitForm"
    >
      <a-form ref="formRef" :model="form" layout="vertical">
        <a-form-item label="敏感词" name="word" :rules="[{ required: true, message: '请输入敏感词' }]">
          <a-input v-model:value="form.word" placeholder="请输入敏感词" allow-clear />
        </a-form-item>
        <a-form-item label="级别" name="level" :rules="[{ required: true, message: '请选择级别' }]">
          <a-select v-model:value="form.level" :options="levelOptions" />
        </a-form-item>
        <a-form-item label="分类（选填）" name="category">
          <a-input v-model:value="form.category" placeholder="如：广告、违禁" allow-clear />
        </a-form-item>
        <div class="form-tip">高危敏感词会阻止内容提交审核。</div>
      </a-form>
    </a-modal>

    <a-modal
      v-model:open="importOpen"
      title="批量导入敏感词"
      :confirm-loading="importing"
      ok-text="导入"
      cancel-text="取消"
      @ok="submitImport"
    >
      <a-form layout="vertical">
        <a-form-item label="敏感词列表（每行一个）" required>
          <a-textarea v-model:value="importText" :rows="8" placeholder="每行一个敏感词，空行与重复项会自动忽略" />
        </a-form-item>
        <a-form-item label="级别">
          <a-select v-model:value="importLevel" :options="levelOptions" />
        </a-form-item>
      </a-form>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { Modal, message } from 'ant-design-vue';
import ProTable from '@/components/ProTable.vue';
import {
  checkSensitiveText,
  createSensitiveWord,
  deleteSensitiveWord,
  fetchSensitiveWords,
  importSensitiveWords,
  updateSensitiveWord,
} from '@/api/audit';

const loading = ref(false);
const saving = ref(false);
const importing = ref(false);
const modalOpen = ref(false);
const importOpen = ref(false);
const formRef = ref<any>(null);

const list = ref<Array<Record<string, any>>>([]);
const total = ref(0);
const page = ref(1);
const pageSize = ref(10);
const keyword = ref('');
const levelFilter = ref<string | undefined>(undefined);

const form = reactive({ id: '', word: '', level: 'NORMAL', category: '' });
const importText = ref('');
const importLevel = ref('NORMAL');

const checkText = ref('');
const checking = ref(false);
const checked = ref(false);
const hits = ref<Array<Record<string, any>>>([]);
const highlightedHtml = ref('');

/** 表格列定义 */
const columns: Array<Record<string, unknown>> = [
  { title: '敏感词', key: 'word', dataIndex: 'word', width: 220 },
  { title: '级别', key: 'level', dataIndex: 'level', width: 120 },
  { title: '分类', key: 'category', dataIndex: 'category', width: 160 },
  { title: '操作', key: 'action', width: 160, fixed: 'right' },
];

/** 级别下拉 */
const levelOptions = [
  { label: '普通', value: 'NORMAL' },
  { label: '高危', value: 'HIGH' },
];

/** 级别筛选下拉（含全部） */
const levelFilterOptions = [{ label: '全部级别', value: '' }, ...levelOptions];

/** 命中词去重统计 */
const uniqueWords = computed(() => {
  const map = new Map<string, { word: string; level: string; count: number }>();
  hits.value.forEach((item) => {
    const word = String(item.word ?? '');
    if (!word) return;
    const exist = map.get(word);
    if (exist) {
      exist.count += 1;
    } else {
      map.set(word, { word, level: String(item.level ?? 'NORMAL'), count: 1 });
    }
  });
  return [...map.values()];
});

/**
 * 加载敏感词分页列表。
 */
async function load() {
  loading.value = true;
  try {
    const result = await fetchSensitiveWords({
      page: page.value,
      pageSize: pageSize.value,
      keyword: keyword.value,
      level: levelFilter.value || undefined,
    });
    list.value = result.list ?? [];
    total.value = result.total ?? 0;
  } finally {
    loading.value = false;
  }
}

/**
 * 分页变化后重新加载。
 * @param current 当前页
 * @param size 每页条数
 */
function handlePageChange(current: number, size: number) {
  page.value = current;
  pageSize.value = size;
  load();
}

/** 筛选条件变化后从第一页重新查询 */
function handleSearch() {
  page.value = 1;
  load();
}

/** 打开新增弹窗 */
function openCreate() {
  form.id = '';
  form.word = '';
  form.level = 'NORMAL';
  form.category = '';
  modalOpen.value = true;
}

/**
 * 打开编辑弹窗并回填数据。
 * @param record 敏感词记录
 */
function openEdit(record: Record<string, any>) {
  form.id = String(record.id ?? '');
  form.word = String(record.word ?? '');
  form.level = String(record.level ?? 'NORMAL');
  form.category = String(record.category ?? '');
  modalOpen.value = true;
}

/** 提交新增/编辑表单 */
async function submitForm() {
  try {
    await formRef.value?.validate();
  } catch {
    return;
  }
  const payload = {
    word: form.word.trim(),
    level: form.level,
    category: form.category.trim() || undefined,
  };
  saving.value = true;
  try {
    if (form.id) {
      await updateSensitiveWord(form.id, payload);
      message.success('已更新');
    } else {
      await createSensitiveWord(payload);
      message.success('已新增');
    }
    modalOpen.value = false;
    await load();
  } finally {
    saving.value = false;
  }
}

/**
 * 删除敏感词（二次确认）。
 * @param record 敏感词记录
 */
function confirmRemove(record: Record<string, any>) {
  Modal.confirm({
    title: '确认删除该敏感词？',
    content: `敏感词「${record.word}」删除后立即从词库移除。`,
    okText: '删除',
    okType: 'danger',
    cancelText: '取消',
    async onOk() {
      await deleteSensitiveWord(String(record.id));
      message.success('已删除');
      await load();
    },
  });
}

/** 打开批量导入弹窗 */
function openImport() {
  importText.value = '';
  importLevel.value = 'NORMAL';
  importOpen.value = true;
}

/** 提交批量导入 */
async function submitImport() {
  const words = importText.value
    .split('\n')
    .map((item) => item.trim())
    .filter(Boolean);
  if (!words.length) {
    message.warning('请输入至少一个敏感词');
    return;
  }
  importing.value = true;
  try {
    const result = await importSensitiveWords(words, importLevel.value);
    message.success(`导入完成：新增 ${result.created ?? 0} 条，跳过 ${result.skipped ?? 0} 条`);
    importOpen.value = false;
    await load();
  } finally {
    importing.value = false;
  }
}

/**
 * 转义 HTML 特殊字符，避免 v-html 注入。
 * @param value 原始文本
 */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * 生成命中高亮的 HTML（先转义再包裹 span）。
 * @param text 原始文本
 * @param matches 命中结果
 */
function buildHighlightedHtml(text: string, matches: Array<Record<string, any>>): string {
  const sorted = matches
    .filter((item) => Number.isInteger(item.index) && String(item.word ?? '').length > 0)
    .map((item) => ({ index: Number(item.index), word: String(item.word) }))
    .sort((a, b) => a.index - b.index);
  let html = '';
  let cursor = 0;
  sorted.forEach((item) => {
    if (item.index < cursor || item.index < 0 || item.index >= text.length) return;
    const end = Math.min(item.index + item.word.length, text.length);
    html += escapeHtml(text.slice(cursor, item.index));
    html += `<span class="audit-highlight">${escapeHtml(text.slice(item.index, end))}</span>`;
    cursor = end;
  });
  html += escapeHtml(text.slice(cursor));
  return html;
}

/** 执行文本敏感词检测 */
async function runCheck() {
  if (!checkText.value.trim()) {
    message.warning('请输入待检测文本');
    return;
  }
  checking.value = true;
  try {
    hits.value = (await checkSensitiveText(checkText.value)) ?? [];
    highlightedHtml.value = buildHighlightedHtml(checkText.value, hits.value);
    checked.value = true;
  } finally {
    checking.value = false;
  }
}

/** 清空检测面板 */
function resetCheck() {
  checkText.value = '';
  hits.value = [];
  highlightedHtml.value = '';
  checked.value = false;
}

onMounted(load);
</script>

<style scoped>
.word-text {
  font-weight: 500;
}
.check-panel {
  margin-top: 16px;
}
.panel-title {
  font-size: 15px;
  font-weight: 600;
  margin-bottom: 12px;
}
.panel-actions {
  display: flex;
  gap: 8px;
  margin-top: 12px;
}
.panel-alert {
  margin-top: 12px;
}
.highlight-box {
  margin-top: 12px;
  padding: 12px;
  border: 1px solid #f0f0f0;
  border-radius: 6px;
  background: #fafafa;
  line-height: 1.8;
  white-space: pre-wrap;
  word-break: break-all;
  max-height: 240px;
  overflow: auto;
}
.hit-list {
  margin-top: 12px;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
</style>
