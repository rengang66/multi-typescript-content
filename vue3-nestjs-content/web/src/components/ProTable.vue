<template>
  <div class="pro-table">
    <div v-if="$slots.toolbar || $slots.search" class="table-toolbar">
      <div class="toolbar-left"><slot name="toolbar" /></div>
      <div class="toolbar-right"><slot name="search" /></div>
    </div>
    <a-table
      :columns="columns"
      :data-source="dataSource"
      :loading="loading"
      :row-key="rowKey"
      :pagination="paginationConfig"
      :row-selection="$slots.selection ? rowSelection : undefined"
      :scroll="scroll"
      size="middle"
      @change="handleChange"
    >
      <template v-if="$slots.bodyCell" #bodyCell="slotProps">
        <slot name="bodyCell" v-bind="slotProps ?? {}" />
      </template>
    </a-table>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';

/** 组件属性 */
const props = withDefaults(
  defineProps<{
    columns: Array<Record<string, unknown>>;
    dataSource: Array<Record<string, any>>;
    loading?: boolean;
    total?: number;
    page?: number;
    pageSize?: number;
    rowKey?: string;
    selectedKeys?: string[];
    scroll?: Record<string, unknown>;
  }>(),
  {
    loading: false,
    total: 0,
    page: 1,
    pageSize: 10,
    rowKey: 'id',
    selectedKeys: () => [],
    scroll: () => ({ x: 'max-content' }),
  },
);

const emit = defineEmits<{
  (e: 'page-change', page: number, pageSize: number): void;
  (e: 'update:selectedKeys', keys: string[]): void;
}>();

const paginationConfig = computed(() => ({
  current: props.page,
  pageSize: props.pageSize,
  total: props.total,
  showSizeChanger: true,
  showTotal: (total: number) => `共 ${total} 条`,
}));

const rowSelection = computed(() => ({
  selectedRowKeys: props.selectedKeys,
  onChange: (keys: Array<string | number>) => emit('update:selectedKeys', keys.map(String)),
}));

/**
 * 分页变化回传父组件。
 * @param pagination 分页信息
 */
function handleChange(pagination: { current?: number; pageSize?: number }) {
  emit('page-change', pagination.current ?? 1, pagination.pageSize ?? 10);
}
</script>
