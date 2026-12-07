<template>
  <div class="image-upload">
    <a-upload
      list-type="picture-card"
      :file-list="fileList"
      :custom-request="customRequest"
      :accept="accept"
      :max-count="maxCount"
      @remove="handleRemove"
      @preview="handlePreview"
    >
      <div v-if="fileList.length < maxCount">
        <PlusOutlined />
        <div class="upload-tip">上传图片</div>
      </div>
    </a-upload>
    <a-modal :open="previewOpen" :footer="null" @cancel="previewOpen = false">
      <img :src="previewUrl" alt="预览" style="width: 100%" />
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { PlusOutlined } from '@ant-design/icons-vue';
import { message } from 'ant-design-vue';
import { uploadMedia } from '@/api/media';

/** 组件属性 */
const props = withDefaults(
  defineProps<{
    modelValue?: string | string[];
    maxCount?: number;
    accept?: string;
  }>(),
  {
    modelValue: () => [],
    maxCount: 5,
    accept: 'image/*',
  },
);

const emit = defineEmits<{ (e: 'update:modelValue', value: string | string[]): void }>();

const previewOpen = ref(false);
const previewUrl = ref('');

const urls = computed<string[]>(() => {
  if (Array.isArray(props.modelValue)) return props.modelValue;
  return props.modelValue ? [props.modelValue] : [];
});

const fileList = computed(() =>
  urls.value.map((url, index) => ({
    uid: `${index}-${url}`,
    name: url.split('/').pop() ?? `image-${index}`,
    status: 'done',
    url,
    thumbUrl: url,
  })),
);

/**
 * 自定义上传：调用后端媒体接口。
 * @param options 上传参数
 */
async function customRequest(options: any) {
  try {
    const result = await uploadMedia(options.file, 'content');
    const current = [...urls.value];
    const next = Array.isArray(props.modelValue) ? [...current, result.url] : [result.url];
    emit('update:modelValue', Array.isArray(props.modelValue) ? next : next[0] ?? '');
    options.onSuccess?.(result);
  } catch (error) {
    message.error((error as Error).message);
    options.onError?.(error);
  }
}

/**
 * 移除图片。
 * @param file 上传项
 */
function handleRemove(file: { url?: string }) {
  const next = urls.value.filter((url) => url !== file.url);
  emit('update:modelValue', Array.isArray(props.modelValue) ? next : next[0] ?? '');
}

/**
 * 预览图片。
 * @param file 上传项
 */
function handlePreview(file: { url?: string; thumbUrl?: string }) {
  previewUrl.value = file.url ?? file.thumbUrl ?? '';
  previewOpen.value = true;
}
</script>

<style scoped>
.upload-tip {
  margin-top: 8px;
  font-size: 12px;
  color: rgba(0, 0, 0, 0.45);
}
</style>
