<template>
  <div class="content-preview">
    <div class="page-card preview-header">
      <div class="header-title">内容预览</div>
      <div class="header-actions">
        <a-radio-group v-model:value="device" size="small" button-style="solid" @change="load">
          <a-radio-button value="pc">PC</a-radio-button>
          <a-radio-button value="mobile">移动端</a-radio-button>
        </a-radio-group>
        <a-button size="small" :loading="loading" @click="load">刷新</a-button>
        <a-button size="small" :disabled="!contentId" @click="goVersions">版本记录</a-button>
        <a-button size="small" @click="goBack">返回</a-button>
      </div>
    </div>

    <a-alert v-if="errorMsg" class="preview-alert" type="error" show-icon :message="errorMsg">
      <template #action>
        <a-button size="small" type="link" @click="load">重试</a-button>
      </template>
    </a-alert>

    <div class="page-card preview-body">
      <a-spin :spinning="loading">
        <template v-if="preview">
          <div class="preview-meta">
            <div class="meta-title">{{ preview?.title || '未命名内容' }}</div>
            <div class="meta-sub text-muted">
              <span>格式：{{ preview?.bodyFormat || 'HTML' }}</span>
              <span v-if="preview?.publishedAt">发布时间：{{ formatTime(preview?.publishedAt) }}</span>
              <span v-if="preview?.subtitle">{{ preview?.subtitle }}</span>
            </div>
          </div>
          <PreviewFrame
            :title="String(preview?.title ?? '')"
            :body="String(preview?.body ?? '')"
            :body-format="String(preview?.bodyFormat ?? 'HTML')"
          />
        </template>
        <a-empty v-else :description="errorMsg || '暂无预览数据'" />
      </a-spin>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import dayjs from 'dayjs';
import PreviewFrame from '@/components/PreviewFrame.vue';
import { fetchPreview } from '@/api/content';

const route = useRoute();
const router = useRouter();

/** 当前内容 id */
const contentId = computed(() => String(route.params.id ?? ''));
/** 设备类型（默认取路由查询参数） */
const device = ref<'pc' | 'mobile'>(route.query.device === 'mobile' ? 'mobile' : 'pc');
const loading = ref(false);
const errorMsg = ref('');
const preview = ref<Record<string, any> | null>(null);

/**
 * 格式化时间。
 * @param value 时间字符串
 */
function formatTime(value?: string) {
  return value ? dayjs(value).format('YYYY-MM-DD HH:mm') : '-';
}

/** 加载预览数据 */
async function load() {
  if (!contentId.value) {
    errorMsg.value = '缺少内容 id，无法预览';
    preview.value = null;
    return;
  }
  loading.value = true;
  errorMsg.value = '';
  try {
    const data = await fetchPreview(contentId.value, device.value);
    preview.value = data ?? null;
    if (!preview.value) errorMsg.value = '未获取到预览数据';
  } catch (error) {
    errorMsg.value = (error as Error).message || '预览加载失败';
    preview.value = null;
  } finally {
    loading.value = false;
  }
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

onMounted(load);
</script>

<style scoped>
.preview-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}
.header-title {
  font-size: 16px;
  font-weight: 600;
}
.header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.preview-alert {
  margin-bottom: 16px;
}
.preview-meta {
  margin-bottom: 16px;
}
.meta-title {
  font-size: 18px;
  font-weight: 600;
  margin-bottom: 6px;
}
.meta-sub {
  display: flex;
  gap: 16px;
  flex-wrap: wrap;
  font-size: 12px;
}
</style>
