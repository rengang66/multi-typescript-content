<template>
  <div class="content-edit">
    <div class="page-card edit-header">
      <div class="edit-title">
        {{ contentId ? '编辑内容' : '新建内容' }}
        <StatusTag v-if="currentStatus" :status="currentStatus" />
      </div>
      <div class="header-actions">
        <a-button v-if="contentId" v-perm="'content:version'" size="small" @click="goVersions">版本记录</a-button>
        <a-button size="small" @click="openPreview">预览</a-button>
        <a-button size="small" @click="goBack">返回</a-button>
      </div>
    </div>

    <a-spin :spinning="loading">
      <a-form ref="formRef" :model="form" :rules="rules" layout="vertical">
        <a-row :gutter="16">
          <a-col :xs="24" :lg="16">
            <div class="page-card">
              <a-form-item label="标题" name="title">
                <a-input v-model:value="form.title" :maxlength="200" show-count placeholder="请输入内容标题" />
              </a-form-item>
              <a-form-item label="副标题" name="subtitle">
                <a-input v-model:value="form.subtitle" :maxlength="200" placeholder="选填" />
              </a-form-item>
              <a-form-item label="摘要" name="summary">
                <a-textarea v-model:value="form.summary" :rows="3" :maxlength="500" show-count placeholder="选填，用于列表与 SEO 描述" />
              </a-form-item>
              <a-form-item label="正文格式">
                <a-radio-group v-model:value="form.bodyFormat" button-style="solid">
                  <a-radio-button value="HTML">富文本（HTML）</a-radio-button>
                  <a-radio-button value="MARKDOWN">Markdown</a-radio-button>
                </a-radio-group>
              </a-form-item>
              <a-form-item label="正文">
                <RichEditor v-if="form.bodyFormat === 'HTML'" v-model="form.body" />
                <MarkdownEditor v-else v-model="form.body" />
              </a-form-item>
            </div>

            <div class="page-card section-card">
              <div class="section-title">
                扩展字段
                <span class="text-muted section-tip">（由所选内容模型的动态字段生成）</span>
              </div>
              <DynamicForm v-if="dynamicFields.length" v-model="extFields" :fields="dynamicFields" />
              <a-empty v-else description="所选模型暂无扩展字段" />
            </div>
          </a-col>

          <a-col :xs="24" :lg="8">
            <div class="page-card">
              <div class="section-title">基础属性</div>
              <a-form-item label="所属栏目" name="categoryId">
                <CategoryTreeSelect v-model="form.categoryId" placeholder="请选择栏目" />
              </a-form-item>
              <a-form-item label="内容模型">
                <a-select
                  v-model:value="form.modelId"
                  placeholder="留空则使用栏目绑定模型"
                  allow-clear
                  :options="modelOptions"
                />
              </a-form-item>
              <a-form-item label="封面图">
                <ImageUpload :model-value="coverValue" :max-count="1" @update:model-value="handleCoverChange" />
              </a-form-item>
              <a-form-item label="标签">
                <a-select
                  v-model:value="form.tagIds"
                  mode="multiple"
                  placeholder="请选择标签"
                  max-tag-count="responsive"
                  :options="tagOptions"
                />
              </a-form-item>
              <a-form-item label="分类">
                <a-select
                  v-model:value="form.classificationIds"
                  mode="multiple"
                  placeholder="请选择分类"
                  max-tag-count="responsive"
                  :options="classificationOptions"
                />
              </a-form-item>
              <a-form-item label="作者">
                <a-input v-model:value="form.author" placeholder="默认为当前用户" />
              </a-form-item>
              <a-form-item label="来源">
                <a-input v-model:value="form.source" placeholder="选填" />
              </a-form-item>
              <a-form-item label="权重">
                <a-input-number v-model:value="form.weight" class="full-width" :min="0" :max="9999" />
                <div class="form-tip">数值越大排序越靠前</div>
              </a-form-item>
              <a-form-item label="置顶">
                <a-switch v-model:checked="form.topFlag" />
              </a-form-item>
              <a-form-item label="推荐">
                <a-switch v-model:checked="form.recommendFlag" />
              </a-form-item>
              <a-form-item label="发布模式">
                <a-radio-group v-model:value="form.publishMode">
                  <a-radio value="MANUAL">手动</a-radio>
                  <a-radio value="SCHEDULED">定时</a-radio>
                </a-radio-group>
              </a-form-item>
              <a-form-item v-if="form.publishMode === 'SCHEDULED'" label="定时发布时间" name="scheduledAt">
                <a-date-picker
                  v-model:value="form.scheduledAt"
                  show-time
                  value-format="YYYY-MM-DD HH:mm:ss"
                  placeholder="请选择发布时间"
                  class="full-width"
                />
              </a-form-item>

              <a-collapse v-model:activeKey="seoActiveKey" ghost>
                <a-collapse-panel key="seo" header="SEO 设置">
                  <a-form-item label="SEO 标题">
                    <a-input v-model:value="form.seoTitle" :maxlength="200" placeholder="留空则使用内容标题" />
                  </a-form-item>
                  <a-form-item label="SEO 关键词">
                    <a-input v-model:value="form.seoKeywords" placeholder="多个关键词用英文逗号分隔" />
                  </a-form-item>
                  <a-form-item label="SEO 描述">
                    <a-textarea v-model:value="form.seoDescription" :rows="2" :maxlength="300" show-count />
                  </a-form-item>
                  <a-form-item label="URL 别名">
                    <a-input v-model:value="form.urlAlias" placeholder="选填，用于生成访问地址" />
                  </a-form-item>
                </a-collapse-panel>
              </a-collapse>
            </div>
          </a-col>
        </a-row>
      </a-form>

      <div class="page-card edit-footer">
        <a-space wrap>
          <a-button type="primary" :loading="saving" @click="handleSaveDraft">保存草稿</a-button>
          <a-button v-perm="'content:submit'" :loading="submitting" @click="handleSubmitAudit">提交审核</a-button>
          <a-button @click="openPreview">预览</a-button>
          <a-button @click="goBack">返回</a-button>
        </a-space>
        <span class="text-muted autosave-tip">{{ autosaveTip }}</span>
      </div>
    </a-spin>

    <a-modal v-model:open="previewOpen" title="内容预览" :footer="null" width="900px">
      <PreviewFrame :title="form.title" :body="form.body" :body-format="form.bodyFormat" />
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import dayjs from 'dayjs';
import { message } from 'ant-design-vue';
import type { FormInstance } from 'ant-design-vue';
import RichEditor from '@/components/RichEditor.vue';
import MarkdownEditor from '@/components/MarkdownEditor.vue';
import ImageUpload from '@/components/ImageUpload.vue';
import CategoryTreeSelect from '@/components/CategoryTreeSelect.vue';
import DynamicForm from '@/components/DynamicForm.vue';
import PreviewFrame from '@/components/PreviewFrame.vue';
import StatusTag from '@/components/StatusTag.vue';
import {
  autosaveContent,
  createContent,
  fetchContent,
  fetchModels,
  submitContent,
  updateContent,
} from '@/api/content';
import { fetchClassificationTree, fetchTags } from '@/api/taxonomy';

/** 动态字段定义（与 DynamicForm 组件的字段类型结构一致） */
interface DynamicFieldItem {
  fieldKey: string;
  label: string;
  type: string;
  required?: boolean;
  options?: string | null;
  rules?: string | null;
}

/** 下拉选项 */
interface SelectOption {
  label: string;
  value: string;
}

const route = useRoute();
const router = useRouter();

/** 当前内容 id（新建时为空） */
const contentId = computed(() => String(route.params.id ?? ''));

const formRef = ref<FormInstance>();
const loading = ref(false);
const saving = ref(false);
const submitting = ref(false);
const previewOpen = ref(false);
const seoActiveKey = ref<string[]>([]);
const models = ref<Array<Record<string, any>>>([]);
const tagOptions = ref<SelectOption[]>([]);
const classificationOptions = ref<SelectOption[]>([]);
const extFields = ref<Record<string, unknown>>({});
const currentStatus = ref('');
const dirty = ref(false);
const autosaving = ref(false);
const lastSavedAt = ref('');

/** 表单数据 */
const form = reactive({
  categoryId: '',
  modelId: '',
  title: '',
  subtitle: '',
  summary: '',
  coverUrl: '',
  bodyFormat: 'HTML',
  body: '',
  tagIds: [] as string[],
  classificationIds: [] as string[],
  author: '',
  source: '',
  keywords: '',
  seoTitle: '',
  seoKeywords: '',
  seoDescription: '',
  urlAlias: '',
  weight: 0,
  topFlag: false,
  recommendFlag: false,
  publishMode: 'MANUAL',
  scheduledAt: '',
});

/** 表单校验规则（定时发布时要求发布时间） */
const rules = computed<Record<string, any[]>>(() => ({
  title: [{ required: true, message: '请输入内容标题', trigger: 'blur' }],
  categoryId: [{ required: true, message: '请选择所属栏目', trigger: 'change' }],
  scheduledAt:
    form.publishMode === 'SCHEDULED'
      ? [{ required: true, message: '请选择定时发布时间', trigger: 'change' }]
      : [],
}));

/** 模型下拉选项 */
const modelOptions = computed<SelectOption[]>(() =>
  models.value.map((item) => ({ label: String(item.name ?? item.code ?? item.id), value: String(item.id) })),
);

/** 封面图（ImageUpload 使用字符串数组） */
const coverValue = computed<string[]>(() => (form.coverUrl ? [form.coverUrl] : []));

/**
 * 封面图变化：单选组件取首项。
 * @param value 图片地址（字符串或数组）
 */
function handleCoverChange(value: string | string[]) {
  form.coverUrl = Array.isArray(value) ? value[0] ?? '' : value;
}

/** 当前模型的动态字段 */
const dynamicFields = computed<DynamicFieldItem[]>(() => {
  const model = models.value.find((item) => String(item.id) === form.modelId);
  const fields = Array.isArray(model?.fields) ? (model?.fields as Array<Record<string, any>>) : [];
  return fields.map((field) => ({
    fieldKey: String(field.fieldKey ?? ''),
    label: String(field.label ?? field.fieldKey ?? ''),
    type: String(field.type ?? 'text'),
    required: Boolean(field.required),
    options: field.options ?? null,
    rules: field.rules ?? null,
  }));
});

/** 自动保存状态提示 */
const autosaveTip = computed(() => {
  if (!contentId.value) return '保存草稿后开启每 30 秒自动保存';
  if (autosaving.value) return '正在自动保存…';
  if (lastSavedAt.value) return `已自动保存：${lastSavedAt.value}`;
  return '每 30 秒自动保存（仅在有改动时触发）';
});

/**
 * 格式化时间。
 * @param value 时间字符串
 */
function formatTime(value?: string) {
  return value ? dayjs(value).format('YYYY-MM-DD HH:mm:ss') : '';
}

/**
 * 递归扁平化分类树为下拉选项。
 * @param nodes 分类树
 * @param depth 当前层级
 * @param prefix 上级名称前缀
 */
function flattenClassifications(
  nodes: Array<Record<string, any>>,
  depth = 0,
  prefix = '',
): SelectOption[] {
  const result: SelectOption[] = [];
  nodes.forEach((node) => {
    const label = `${prefix}${String(node.name ?? '')}`;
    result.push({ label, value: String(node.id) });
    if (Array.isArray(node.children) && node.children.length) {
      result.push(...flattenClassifications(node.children as Array<Record<string, any>>, depth + 1, `${label} / `));
    }
  });
  return result;
}

/** 加载模型、标签、分类等下拉数据 */
async function loadOptions() {
  const [modelList, tagResult, classificationTree] = await Promise.all([
    fetchModels().catch(() => []),
    fetchTags({ page: 1, pageSize: 100 }).catch(() => ({ list: [] as Array<Record<string, any>> })),
    fetchClassificationTree().catch(() => []),
  ]);
  models.value = modelList ?? [];
  tagOptions.value = (tagResult?.list ?? []).map((tag) => ({
    label: String(tag.name ?? tag.id),
    value: String(tag.id),
  }));
  classificationOptions.value = flattenClassifications((classificationTree ?? []) as Array<Record<string, any>>);
}

/**
 * 用详情数据回填表单。
 * @param data 内容详情
 */
function fillForm(data: Record<string, any>) {
  form.categoryId = String(data.categoryId ?? '');
  form.modelId = String(data.modelId ?? '');
  form.title = String(data.title ?? '');
  form.subtitle = String(data.subtitle ?? '');
  form.summary = String(data.summary ?? '');
  form.coverUrl = String(data.coverUrl ?? '');
  form.bodyFormat = data.bodyFormat === 'MARKDOWN' ? 'MARKDOWN' : 'HTML';
  form.body = String(data.body ?? '');
  form.tagIds = Array.isArray(data.tagIds) ? data.tagIds.map(String) : [];
  form.classificationIds = Array.isArray(data.classificationIds) ? data.classificationIds.map(String) : [];
  form.author = String(data.author ?? '');
  form.source = String(data.source ?? '');
  form.keywords = String(data.keywords ?? '');
  form.seoTitle = String(data.seoTitle ?? '');
  form.seoKeywords = String(data.seoKeywords ?? '');
  form.seoDescription = String(data.seoDescription ?? '');
  form.urlAlias = String(data.urlAlias ?? '');
  form.weight = Number(data.weight ?? 0);
  form.topFlag = Boolean(data.topFlag);
  form.recommendFlag = Boolean(data.recommendFlag);
  form.publishMode = data.publishMode === 'SCHEDULED' ? 'SCHEDULED' : 'MANUAL';
  form.scheduledAt = formatTime(data.scheduledAt);
  extFields.value = data.extFields && typeof data.extFields === 'object' ? (data.extFields as Record<string, unknown>) : {};
  currentStatus.value = String(data.status ?? '');
  nextTick(() => {
    dirty.value = false;
  });
}

/** 加载内容详情（新建时重置表单） */
async function loadDetail() {
  if (!contentId.value) {
    currentStatus.value = '';
    dirty.value = false;
    return;
  }
  loading.value = true;
  try {
    const data = await fetchContent(contentId.value);
    fillForm(data ?? {});
  } catch {
    currentStatus.value = '';
  } finally {
    loading.value = false;
  }
}

/**
 * 校验表单。
 */
async function validateForm(): Promise<boolean> {
  try {
    await formRef.value?.validate();
    return true;
  } catch {
    message.warning('请先完善必填项');
    return false;
  }
}

/** 组装提交给后端的表单数据 */
function buildPayload(): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    categoryId: form.categoryId,
    title: form.title,
    subtitle: form.subtitle,
    summary: form.summary,
    coverUrl: form.coverUrl,
    body: form.body,
    bodyFormat: form.bodyFormat,
    author: form.author,
    source: form.source,
    keywords: form.keywords,
    seoTitle: form.seoTitle,
    seoKeywords: form.seoKeywords,
    seoDescription: form.seoDescription,
    urlAlias: form.urlAlias,
    weight: Number(form.weight ?? 0),
    topFlag: form.topFlag,
    recommendFlag: form.recommendFlag,
    publishMode: form.publishMode,
    extFields: extFields.value,
    tagIds: form.tagIds,
    classificationIds: form.classificationIds,
  };
  if (form.modelId) payload.modelId = form.modelId;
  if (form.publishMode === 'SCHEDULED' && form.scheduledAt) {
    payload.scheduledAt = dayjs(form.scheduledAt).toISOString();
  }
  return payload;
}

/**
 * 保存内容（新建或更新）。
 * @returns 内容 id
 */
async function saveContent(): Promise<string> {
  const payload = buildPayload();
  if (contentId.value) {
    await updateContent(contentId.value, payload);
    dirty.value = false;
    return contentId.value;
  }
  const created = (await createContent(payload)) as Record<string, any>;
  const newId = String(created?.id ?? '');
  dirty.value = false;
  if (newId) await router.replace(`/content/edit/${newId}`);
  return newId;
}

/** 保存草稿 */
async function handleSaveDraft() {
  if (!(await validateForm())) return;
  saving.value = true;
  try {
    await saveContent();
    message.success('保存成功');
  } finally {
    saving.value = false;
  }
}

/** 保存并提交审核 */
async function handleSubmitAudit() {
  if (!(await validateForm())) return;
  submitting.value = true;
  try {
    const id = await saveContent();
    if (!id) {
      message.warning('保存失败，无法提交审核');
      return;
    }
    await submitContent(id);
    message.success('已提交审核');
    await loadDetail();
  } finally {
    submitting.value = false;
  }
}

/** 打开预览弹窗 */
function openPreview() {
  if (!form.title.trim()) {
    message.warning('请先填写标题再预览');
    return;
  }
  previewOpen.value = true;
}

/** 返回列表页 */
function goBack() {
  router.push('/content/list');
}

/** 跳转版本记录页 */
function goVersions() {
  if (!contentId.value) return;
  router.push(`/content/versions/${contentId.value}`);
}

/** 定时自动保存定时器 */
let autosaveTimer: ReturnType<typeof setInterval> | undefined;

/**
 * 执行一次自动保存（仅在有改动时调用后端）。
 */
async function runAutosave() {
  if (!contentId.value || !dirty.value || autosaving.value || saving.value || submitting.value) return;
  autosaving.value = true;
  try {
    await autosaveContent(contentId.value, {
      title: form.title,
      summary: form.summary,
      body: form.body,
      extFields: extFields.value,
    });
    dirty.value = false;
    lastSavedAt.value = dayjs().format('HH:mm:ss');
  } catch {
    // 自动保存失败保持脏标记，等待下次重试
  } finally {
    autosaving.value = false;
  }
}

/** 监听表单与扩展字段变化，标记为有改动 */
watch([() => form, extFields], () => {
  dirty.value = true;
}, { deep: true });

/** 路由参数变化时重新加载详情 */
watch(contentId, (value) => {
  if (value) loadDetail();
});

onMounted(async () => {
  await loadOptions();
  await loadDetail();
  dirty.value = false;
  autosaveTimer = setInterval(() => {
    void runAutosave();
  }, 30000);
});

onBeforeUnmount(() => {
  if (autosaveTimer) clearInterval(autosaveTimer);
  autosaveTimer = undefined;
});
</script>

<style scoped>
.edit-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}
.edit-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 16px;
  font-weight: 600;
}
.header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
.section-card {
  margin-top: 16px;
}
.section-title {
  font-size: 14px;
  font-weight: 600;
  margin-bottom: 12px;
}
.section-tip {
  font-size: 12px;
  font-weight: 400;
}
.edit-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 16px;
  flex-wrap: wrap;
  gap: 8px;
}
.autosave-tip {
  font-size: 12px;
}
</style>
