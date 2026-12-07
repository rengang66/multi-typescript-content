<template>
  <a-tree-select
    :value="modelValue"
    :tree-data="treeData"
    :placeholder="placeholder"
    :allow-clear="allowClear"
    tree-default-expand-all
    show-search
    tree-node-filter-prop="label"
    style="width: 100%"
    @update:value="(value: string) => emit('update:modelValue', value)"
  />
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import { fetchCategoryTree } from '@/api/content';

/** 组件属性 */
const props = withDefaults(
  defineProps<{
    modelValue?: string;
    siteId?: string;
    placeholder?: string;
    allowClear?: boolean;
  }>(),
  { modelValue: '', placeholder: '请选择栏目', allowClear: true },
);

const emit = defineEmits<{ (e: 'update:modelValue', value: string): void }>();
const treeData = ref<Array<Record<string, any>>>([]);

/**
 * 栏目树转 TreeSelect 数据。
 * @param nodes 栏目树
 */
function toTreeData(nodes: Array<Record<string, any>>): Array<Record<string, any>> {
  return nodes.map((node) => ({
    label: node.name,
    value: node.id,
    children: node.children?.length ? toTreeData(node.children) : undefined,
  }));
}

/** 加载栏目树 */
async function load() {
  const data = await fetchCategoryTree(props.siteId);
  treeData.value = toTreeData(data ?? []);
}

watch(() => props.siteId, load);
onMounted(load);
</script>
