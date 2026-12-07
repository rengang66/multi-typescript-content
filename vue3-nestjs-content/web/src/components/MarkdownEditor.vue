<template>
  <MdEditor :model-value="modelValue" :style="{ height }" :preview="true" @update:model-value="handleChange" />
</template>

<script setup lang="ts">
import { MdEditor } from 'md-editor-v3';
import 'md-editor-v3/lib/style.css';

/** 组件属性 */
const props = withDefaults(defineProps<{ modelValue?: string; height?: string }>(), {
  modelValue: '',
  height: '420px',
});
const emit = defineEmits<{ (e: 'update:modelValue', value: string): void }>();

/**
 * 回传 Markdown 内容。
 * @param value 内容
 */
function handleChange(value: string) {
  emit('update:modelValue', value ?? '');
}
</script>
