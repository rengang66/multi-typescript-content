<template>
  <div class="page-container">
    <a-card :bordered="false" class="page-card">
      <div class="table-toolbar">
        <div class="toolbar-left">
          <a-space wrap>
            <a-input-search v-model:value="keyword" placeholder="搜索配置键或分组" allow-clear class="config-search" />
            <a-button :loading="loading" @click="loadConfigs">
              <ReloadOutlined />
              刷新
            </a-button>
          </a-space>
        </div>
        <div class="toolbar-right">
          <a-space wrap>
            <span class="form-tip">加密项以 ****** 展示，留空表示不修改原值</span>
            <a-button v-perm="'config:manage'" type="primary" :loading="saving" @click="handleSave">
              <SaveOutlined />
              保存修改
            </a-button>
          </a-space>
        </div>
      </div>

      <a-spin :spinning="loading">
        <a-empty v-if="!groupList.length" description="暂无系统配置" />
        <a-collapse v-else v-model:active-key="activeKeys" :bordered="false">
          <a-collapse-panel v-for="group in groupList" :key="group.key" :header="`${group.label}（${group.list.length} 项）`">
            <div v-for="item in group.list" :key="item.key" class="config-item">
              <div class="config-label">
                <div class="config-key">{{ item.key }}</div>
                <div class="config-desc text-muted">{{ item.description || '暂无描述' }}</div>
              </div>
              <div class="config-control">
                <a-switch
                  v-if="kindOf(item) === 'boolean'"
                  v-model:checked="formValues[item.key]"
                  checked-children="开启"
                  un-checked-children="关闭"
                />
                <a-input-number
                  v-else-if="kindOf(item) === 'number'"
                  v-model:value="formValues[item.key]"
                  class="config-number"
                />
                <a-input
                  v-else
                  v-model:value="formValues[item.key]"
                  :placeholder="item.encrypted ? '留空不修改' : '请输入配置值'"
                />
                <a-tag v-if="item.encrypted" color="orange">加密</a-tag>
                <span v-if="dirtyKeys.includes(item.key)" class="config-dirty">已修改</span>
              </div>
            </div>
          </a-collapse-panel>
        </a-collapse>
      </a-spin>
    </a-card>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { message } from 'ant-design-vue';
import { ReloadOutlined, SaveOutlined } from '@ant-design/icons-vue';
import { fetchConfigs, updateConfigs } from '@/api/system';

/** 配置项记录 */
interface ConfigRecord {
  key: string;
  value: string;
  group?: string | null;
  description?: string | null;
  encrypted?: boolean;
  [key: string]: any;
}

/** 加密配置项的脱敏占位符 */
const MASK_VALUE = '******';

/** 分组中文名称映射 */
const GROUP_LABELS: Record<string, string> = {
  upload: '上传设置',
  watermark: '图片水印',
  comment: '评论设置',
  site: '站点设置',
  security: '安全策略',
  notify: '通知设置',
  stats: '统计设置',
  publish: '发布设置',
};

const configs = ref<ConfigRecord[]>([]);
const loading = ref(false);
const saving = ref(false);
const keyword = ref('');
const activeKeys = ref<string[]>([]);

/** 表单值：与配置 key 一一对应 */
const formValues = reactive<Record<string, any>>({});

/** 按分组聚合后的配置列表 */
const groupList = computed(() => {
  const text = keyword.value.trim().toLowerCase();
  const matched = text
    ? configs.value.filter(
        (item) =>
          item.key.toLowerCase().includes(text) ||
          (item.group ?? '').toLowerCase().includes(text) ||
          (item.description ?? '').toLowerCase().includes(text),
      )
    : configs.value;
  const map = new Map<string, ConfigRecord[]>();
  matched.forEach((item) => {
    const group = item.group ?? 'default';
    if (!map.has(group)) map.set(group, []);
    (map.get(group) as ConfigRecord[]).push(item);
  });
  return [...map.entries()].map(([group, list]) => ({
    key: group,
    label: GROUP_LABELS[group] ?? group,
    list,
  }));
});

/** 已修改的配置键 */
const dirtyKeys = computed(() =>
  configs.value
    .filter((item) => {
      const current = normalizeValue(formValues[item.key]);
      if (item.encrypted) return current !== '' && current !== MASK_VALUE;
      return current !== String(item.value ?? '');
    })
    .map((item) => item.key),
);

/**
 * 把表单值统一转为字符串，便于与原值比较。
 * @param value 表单值
 */
function normalizeValue(value: unknown): string {
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (value === null || value === undefined) return '';
  return String(value);
}

/**
 * 推断配置项的控件类型。
 * @param item 配置项
 */
function kindOf(item: ConfigRecord): 'boolean' | 'number' | 'string' {
  const value = String(item.value ?? '').trim().toLowerCase();
  if (value === 'true' || value === 'false') return 'boolean';
  if (value !== '' && Number.isFinite(Number(value))) return 'number';
  return 'string';
}

/**
 * 初始化单条配置的表单值。
 * @param item 配置项
 */
function initFormValue(item: ConfigRecord) {
  const kind = kindOf(item);
  if (kind === 'boolean') formValues[item.key] = String(item.value).toLowerCase() === 'true';
  else if (kind === 'number') formValues[item.key] = Number(item.value);
  else formValues[item.key] = item.encrypted ? MASK_VALUE : String(item.value ?? '');
}

/** 加载系统配置 */
async function loadConfigs() {
  loading.value = true;
  try {
    const result = await fetchConfigs();
    configs.value = (Array.isArray(result) ? result : []) as ConfigRecord[];
    Object.keys(formValues).forEach((key) => delete formValues[key]);
    configs.value.forEach(initFormValue);
    activeKeys.value = [...new Set(configs.value.map((item) => item.group ?? 'default'))];
  } catch {
    configs.value = [];
  } finally {
    loading.value = false;
  }
}

/** 保存已修改的配置项 */
async function handleSave() {
  if (!dirtyKeys.value.length) {
    message.info('没有需要保存的修改');
    return;
  }
  const items = dirtyKeys.value
    .map((key) => configs.value.find((item) => item.key === key))
    .filter((item): item is ConfigRecord => Boolean(item))
    .map((item) => ({
      key: item.key,
      value: normalizeValue(formValues[item.key]),
      group: item.group ?? undefined,
      description: item.description ?? undefined,
      encrypted: Boolean(item.encrypted),
    }));
  saving.value = true;
  try {
    await updateConfigs(items);
    message.success(`已保存 ${items.length} 项配置`);
    await loadConfigs();
  } finally {
    saving.value = false;
  }
}

onMounted(loadConfigs);
</script>

<style scoped>
.config-search {
  width: 260px;
}
.config-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 10px 0;
  border-bottom: 1px dashed #f0f0f0;
}
.config-item:last-child {
  border-bottom: none;
}
.config-label {
  min-width: 260px;
  flex: 1;
}
.config-key {
  font-family: Menlo, Consolas, monospace;
  font-size: 13px;
}
.config-desc {
  font-size: 12px;
}
.config-control {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 320px;
}
.config-control :deep(.ant-input) {
  width: 100%;
}
.config-number {
  width: 100%;
}
.config-dirty {
  font-size: 12px;
  color: #fa8c16;
}
</style>
