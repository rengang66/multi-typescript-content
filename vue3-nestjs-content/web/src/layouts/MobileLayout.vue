<template>
  <div class="mobile-layout">
    <header class="mobile-header">
      <ArrowLeftOutlined v-if="showBack" class="back" @click="router.back()" />
      <span class="title">{{ route.meta.title ?? '移动审批' }}</span>
    </header>
    <main class="mobile-content">
      <router-view />
    </main>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ArrowLeftOutlined } from '@ant-design/icons-vue';

const route = useRoute();
const router = useRouter();
const showBack = computed(() => route.path !== '/mobile/audit');
</script>

<style scoped>
.mobile-layout {
  min-height: 100vh;
  background: #f0f2f5;
}
.mobile-header {
  position: sticky;
  top: 0;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 48px;
  background: #fff;
  border-bottom: 1px solid #f0f0f0;
}
.back {
  position: absolute;
  left: 16px;
  font-size: 16px;
}
.title {
  font-size: 16px;
  font-weight: 500;
}
.mobile-content {
  padding: 12px;
}
</style>
