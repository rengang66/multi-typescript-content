<template>
  <a-tag :color="meta.color">{{ meta.label }}</a-tag>
</template>

<script setup lang="ts">
import { computed } from 'vue';

/** 组件属性 */
const props = defineProps<{ status?: string }>();

/** 状态展示映射 */
const STATUS_MAP: Record<string, { label: string; color: string }> = {
  DRAFT: { label: '草稿', color: 'default' },
  PENDING: { label: '待提交', color: 'orange' },
  AUDITING: { label: '审核中', color: 'blue' },
  REJECTED: { label: '已驳回', color: 'red' },
  APPROVED: { label: '已通过', color: 'cyan' },
  PUBLISHED: { label: '已发布', color: 'green' },
  OFFLINE: { label: '已下线', color: 'default' },
  ARCHIVED: { label: '已归档', color: 'default' },
  SUCCESS: { label: '成功', color: 'green' },
  FAILED: { label: '失败', color: 'red' },
  ACTIVE: { label: '启用', color: 'green' },
  DISABLED: { label: '停用', color: 'default' },
  LOCKED: { label: '锁定', color: 'red' },
  PENDING_AUDIT: { label: '待审核', color: 'orange' },
};

const meta = computed(() => STATUS_MAP[props.status ?? ''] ?? { label: props.status ?? '-', color: 'default' });
</script>
