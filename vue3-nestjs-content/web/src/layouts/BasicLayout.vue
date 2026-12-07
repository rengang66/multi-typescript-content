<template>
  <a-layout class="basic-layout">
    <a-layout-sider v-model:collapsed="app.collapsed" :trigger="null" collapsible width="220">
      <div class="logo">{{ app.collapsed ? 'CMS' : '内容管理系统' }}</div>
      <MenuTree :menus="permission.menus" />
    </a-layout-sider>
    <a-layout>
      <a-layout-header class="layout-header">
        <div class="header-left">
          <MenuUnfoldOutlined v-if="app.collapsed" class="trigger" @click="app.toggleCollapsed" />
          <MenuFoldOutlined v-else class="trigger" @click="app.toggleCollapsed" />
          <span class="page-title">{{ route.meta.title ?? '' }}</span>
        </div>
        <div class="header-right">
          <a-badge :count="unreadCount" :offset="[-2, 4]">
            <BellOutlined class="header-icon" />
          </a-badge>
          <a-dropdown>
            <span class="user-entry">
              <a-avatar size="small">{{ auth.displayName.slice(0, 1) }}</a-avatar>
              <span class="user-name">{{ auth.displayName }}</span>
            </span>
            <template #overlay>
              <a-menu>
                <a-menu-item key="mobile" @click="router.push('/mobile/audit')">移动审批</a-menu-item>
                <a-menu-divider />
                <a-menu-item key="logout" @click="handleLogout">退出登录</a-menu-item>
              </a-menu>
            </template>
          </a-dropdown>
        </div>
      </a-layout-header>
      <a-layout-content class="layout-content">
        <router-view />
      </a-layout-content>
    </a-layout>
  </a-layout>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { MenuFoldOutlined, MenuUnfoldOutlined, BellOutlined } from '@ant-design/icons-vue';
import MenuTree from '@/components/MenuTree.vue';
import { useAppStore } from '@/stores/app';
import { useAuthStore } from '@/stores/auth';
import { usePermissionStore } from '@/stores/permission';
import { fetchUnreadCount } from '@/api/system';

const route = useRoute();
const router = useRouter();
const app = useAppStore();
const auth = useAuthStore();
const permission = usePermissionStore();
const unreadCount = ref(0);

/** 退出登录并回到登录页 */
async function handleLogout() {
  await auth.logout();
  permission.reset();
  router.replace('/login');
}

onMounted(async () => {
  try {
    const result = await fetchUnreadCount();
    unreadCount.value = Number(result?.count ?? 0);
  } catch {
    unreadCount.value = 0;
  }
});
</script>

<style scoped>
.basic-layout {
  min-height: 100vh;
}
.logo {
  height: 56px;
  line-height: 56px;
  text-align: center;
  color: #fff;
  font-weight: 600;
  letter-spacing: 1px;
  background: rgba(255, 255, 255, 0.08);
}
.layout-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: #fff;
  padding: 0 20px;
  height: 56px;
  line-height: 56px;
  box-shadow: 0 1px 4px rgba(0, 21, 41, 0.08);
}
.header-left {
  display: flex;
  align-items: center;
  gap: 12px;
}
.trigger {
  font-size: 18px;
  cursor: pointer;
}
.page-title {
  font-weight: 500;
}
.header-right {
  display: flex;
  align-items: center;
  gap: 20px;
}
.header-icon {
  font-size: 18px;
  cursor: pointer;
}
.user-entry {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
}
.user-name {
  font-size: 14px;
}
.layout-content {
  padding: 16px;
  overflow: auto;
}
</style>
