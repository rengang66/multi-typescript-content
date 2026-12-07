<template>
  <a-form layout="vertical">
    <a-row :gutter="16">
      <a-col v-for="field in fields" :key="field.fieldKey" :span="field.type === 'richtext' ? 24 : 12">
        <a-form-item :label="field.label" :required="field.required">
          <a-input
            v-if="field.type === 'text' || field.type === 'relation'"
            :value="asString(field.fieldKey)"
            :placeholder="`请输入${field.label}`"
            @update:value="(value: string) => updateField(field.fieldKey, value)"
          />
          <a-textarea
            v-else-if="field.type === 'textarea'"
            :value="asString(field.fieldKey)"
            :rows="3"
            :placeholder="`请输入${field.label}`"
            @update:value="(value: string) => updateField(field.fieldKey, value)"
          />
          <RichEditor
            v-else-if="field.type === 'richtext'"
            :model-value="asString(field.fieldKey)"
            @update:model-value="(value: string) => updateField(field.fieldKey, value)"
          />
          <ImageUpload
            v-else-if="field.type === 'image'"
            :model-value="asStringArray(field.fieldKey)"
            @update:model-value="(value: string | string[]) => updateField(field.fieldKey, normalizeStrings(value))"
          />
          <a-input
            v-else-if="field.type === 'video' || field.type === 'file'"
            :value="asString(field.fieldKey)"
            :placeholder="`请输入${field.label}地址`"
            @update:value="(value: string) => updateField(field.fieldKey, value)"
          />
          <a-input-number
            v-else-if="field.type === 'number'"
            :value="asNumber(field.fieldKey)"
            class="full-width"
            @update:value="(value: number) => updateField(field.fieldKey, value)"
          />
          <a-date-picker
            v-else-if="field.type === 'date'"
            :value="asString(field.fieldKey)"
            class="full-width"
            value-format="YYYY-MM-DD"
            @update:value="(value: string) => updateField(field.fieldKey, value)"
          />
          <a-select
            v-else-if="field.type === 'select'"
            :value="asString(field.fieldKey)"
            :options="optionsOf(field)"
            allow-clear
            @update:value="(value: string) => updateField(field.fieldKey, value)"
          />
          <a-input
            v-else
            :value="asString(field.fieldKey)"
            @update:value="(value: string) => updateField(field.fieldKey, value)"
          />
        </a-form-item>
      </a-col>
    </a-row>
  </a-form>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import RichEditor from './RichEditor.vue';
import ImageUpload from './ImageUpload.vue';

/** 动态字段定义 */
export interface DynamicField {
  fieldKey: string;
  label: string;
  type: string;
  required?: boolean;
  options?: string | null;
  rules?: string | null;
}

/** 组件属性 */
const props = defineProps<{ fields: DynamicField[]; modelValue?: Record<string, unknown> }>();
const emit = defineEmits<{ (e: 'update:modelValue', value: Record<string, unknown>): void }>();

const model = computed(() => props.modelValue ?? {});

/**
 * 更新单个字段并回传整个对象。
 * @param key 字段 key
 * @param value 字段值
 */
function updateField(key: string, value: unknown) {
  emit('update:modelValue', { ...model.value, [key]: value });
}

/**
 * 取字符串值。
 * @param key 字段 key
 */
function asString(key: string): string {
  const value = model.value[key];
  return value === null || value === undefined ? '' : String(value);
}

/**
 * 取数字值。
 * @param key 字段 key
 */
function asNumber(key: string): number | undefined {
  const value = model.value[key];
  return typeof value === 'number' ? value : value ? Number(value) : undefined;
}

/**
 * 取数组值（图片多选）。
 * @param key 字段 key
 */
function asStringArray(key: string): string[] {
  const value = model.value[key];
  if (Array.isArray(value)) return value.map(String);
  return value ? [String(value)] : [];
}

/**
 * 将单值或多值统一为字符串数组。
 * @param value 原始值
 */
function normalizeStrings(value: string | string[]): string[] {
  if (Array.isArray(value)) return value;
  return value ? [value] : [];
}

/**
 * 解析 select 字段选项。
 * @param field 字段定义
 */
function optionsOf(field: DynamicField) {
  try {
    const parsed = field.options ? JSON.parse(field.options) : [];
    return (Array.isArray(parsed) ? parsed : []).map((item: string) => ({ label: item, value: item }));
  } catch {
    return [];
  }
}
</script>
