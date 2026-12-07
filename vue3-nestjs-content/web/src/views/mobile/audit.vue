<template>
  <div class="mobile-audit">
    <a-spin :spinning="loading">
      <a-empty v-if="!items.length" description="暂无待审核内容" />
      <a-card v-for="item in items" :key="item.taskId" class="audit-card" size="small">
        <div class="audit-title">{{ item.content.title }}</div>
        <div class="text-muted">{{ item.content.categoryName }} · {{ item.node }}</div>
        <div class="audit-summary">{{ item.content.summary || '暂无摘要' }}</div>
        <div class="audit-actions">
          <a-button size="small" @click="openReject(item)">驳回</a-button>
          <a-button type="primary" size="small" @click="openPass(item)">通过</a-button>
        </div>
      </a-card>
    </a-spin>

    <a-modal v-model:open="modalOpen" :title="action === 'pass' ? '审核通过' : '审核驳回'" @ok="submitAction">
      <a-textarea v-model:value="comment" :rows="3" placeholder="填写审核意见（驳回时必填）" />
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { message } from 'ant-design-vue';
import { fetchPendingAudits, passAudit, rejectAudit } from '@/api/audit';

const loading = ref(false);
const items = ref<Array<Record<string, any>>>([]);
const modalOpen = ref(false);
const comment = ref('');
const action = ref<'pass' | 'reject'>('pass');
const current = ref<Record<string, any> | null>(null);

/** 加载待审核列表 */
async function load() {
  loading.value = true;
  try {
    const result = await fetchPendingAudits({ page: 1, pageSize: 50 });
    items.value = result.list ?? [];
  } finally {
    loading.value = false;
  }
}

/**
 * 打开通过弹窗。
 * @param item 审核项
 */
function openPass(item: Record<string, any>) {
  current.value = item;
  action.value = 'pass';
  comment.value = '';
  modalOpen.value = true;
}

/**
 * 打开驳回弹窗。
 * @param item 审核项
 */
function openReject(item: Record<string, any>) {
  current.value = item;
  action.value = 'reject';
  comment.value = '';
  modalOpen.value = true;
}

/** 提交审核动作 */
async function submitAction() {
  if (!current.value) return;
  if (action.value === 'reject' && !comment.value.trim()) {
    message.warning('驳回时请填写审核意见');
    return;
  }
  const contentId = current.value.content.id as string;
  if (action.value === 'pass') {
    await passAudit(contentId, comment.value);
  } else {
    await rejectAudit(contentId, comment.value);
  }
  message.success('处理成功');
  modalOpen.value = false;
  await load();
}

onMounted(load);
</script>

<style scoped>
.mobile-audit {
  min-height: 60vh;
}
.audit-card {
  margin-bottom: 12px;
}
.audit-title {
  font-size: 16px;
  font-weight: 600;
  margin-bottom: 4px;
}
.audit-summary {
  margin: 8px 0;
  color: #595959;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.audit-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
