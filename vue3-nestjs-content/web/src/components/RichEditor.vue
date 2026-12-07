<template>
  <div class="rich-editor">
    <Toolbar :editor="editorRef" :default-config="toolbarConfig" mode="default" />
    <Editor
      :model-value="valueHtml"
      :default-config="editorConfig"
      mode="default"
      :style="{ height: height, overflowY: 'hidden' }"
      @on-created="handleCreated"
      @on-change="handleChange"
    />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import { Editor, Toolbar } from '@wangeditor/editor-for-vue';
import type { IDomEditor } from '@wangeditor/editor';
import { uploadMedia } from '@/api/media';

/** 组件属性 */
const props = withDefaults(defineProps<{ modelValue?: string; height?: string }>(), {
  modelValue: '',
  height: '420px',
});
const emit = defineEmits<{ (e: 'update:modelValue', value: string): void }>();

const editorRef = shallowRef<IDomEditor>();
const valueHtml = ref(props.modelValue ?? '');

const toolbarConfig = {
  excludeKeys: ['group-video', 'fullScreen'],
};

/** 编辑器配置：图片上传走后端媒体接口 */
const editorConfig = {
  placeholder: '请输入正文内容…',
  MENU_CONF: {
    uploadImage: {
      async customUpload(file: File, insertFn: (url: string, alt: string, href: string) => void) {
        const result = await uploadMedia(file, 'content');
        insertFn(result.url, result.name ?? '', result.url);
      },
    },
  },
};

/**
 * 记录编辑器实例。
 * @param editor 编辑器实例
 */
function handleCreated(editor: IDomEditor) {
  editorRef.value = editor;
}

/**
 * 内容变化回传。
 * @param editor 编辑器实例
 */
function handleChange(editor: IDomEditor) {
  const html = editor.getHtml();
  valueHtml.value = html;
  emit('update:modelValue', html === '<p><br></p>' ? '' : html);
}

watch(
  () => props.modelValue,
  (value) => {
    if (value !== valueHtml.value) valueHtml.value = value ?? '';
  },
);

onBeforeUnmount(() => {
  editorRef.value?.destroy();
});
</script>

<style scoped>
.rich-editor {
  border: 1px solid #d9d9d9;
  border-radius: 6px;
  overflow: hidden;
  z-index: 10;
}
</style>
