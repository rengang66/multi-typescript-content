<template>
  <a-timeline>
    <a-timeline-item v-for="item in records" :key="item.id" :color="item.result === 'PASS' ? 'green' : 'red'">
      <div class="record-title">
        {{ item.flowNode }} · {{ item.result === 'PASS' ? '通过' : '驳回' }}
        <span class="text-muted">{{ formatTime(item.createdAt) }}</span>
      </div>
      <div v-if="item.comment" class="record-comment">意见：{{ item.comment }}</div>
      <div class="text-muted">审核人：{{ item.auditorId }}</div>
    </a-timeline-item>
    <a-timeline-item v-if="!records.length" color="gray">暂无审核记录</a-timeline-item>
  </a-timeline>
</template>

<script setup lang="ts">
import dayjs from 'dayjs';

defineProps<{ records: Array<Record<string, any>> }>();

/**
 * 格式化时间。
 * @param value 时间字符串
 */
function formatTime(value?: string) {
  return value ? dayjs(value).format('YYYY-MM-DD HH:mm') : '-';
}
</script>

<style scoped>
.record-title {
  display: flex;
  gap: 12px;
  font-weight: 500;
}
.record-comment {
  margin: 4px 0;
  color: #595959;
}
</style>
