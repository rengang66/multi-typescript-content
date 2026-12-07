<template>
  <a-menu
    theme="dark"
    mode="inline"
    :selected-keys="[route.path]"
    :open-keys="openKeys"
    @openChange="(keys: string[]) => (openKeys = keys)"
  >
    <template v-for="menu in menus" :key="menu.code">
      <a-sub-menu v-if="menu.children?.length" :key="menu.code">
        <template #title>
          <component :is="resolveIcon(menu.icon)" v-if="resolveIcon(menu.icon)" />
          <span>{{ menu.name }}</span>
        </template>
        <a-menu-item
          v-for="child in menu.children.filter((item) => !item.hidden)"
          :key="child.path"
          @click="router.push(child.path)"
        >
          {{ child.name }}
        </a-menu-item>
      </a-sub-menu>
      <a-menu-item v-else :key="menu.path" @click="router.push(menu.path)">
        <component :is="resolveIcon(menu.icon)" v-if="resolveIcon(menu.icon)" />
        <span>{{ menu.name }}</span>
      </a-menu-item>
    </template>
  </a-menu>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  AppstoreOutlined,
  BarChartOutlined,
  CommentOutlined,
  DashboardOutlined,
  FileTextOutlined,
  MobileOutlined,
  PictureOutlined,
  SafetyCertificateOutlined,
  SendOutlined,
  SettingOutlined,
  TagsOutlined,
} from '@ant-design/icons-vue';
import type { MenuNode } from '@/api/auth';

/** 组件属性 */
const props = defineProps<{ menus: MenuNode[] }>();
const route = useRoute();
const router = useRouter();
const openKeys = ref<string[]>([]);

/** 图标映射（后端仅返回图标名称） */
const iconMap: Record<string, unknown> = {
  DashboardOutlined,
  FileTextOutlined,
  SafetyCertificateOutlined,
  SendOutlined,
  AppstoreOutlined,
  PictureOutlined,
  TagsOutlined,
  CommentOutlined,
  BarChartOutlined,
  SettingOutlined,
  MobileOutlined,
};

/**
 * 解析图标组件。
 * @param name 图标名称
 */
function resolveIcon(name?: string) {
  return name ? iconMap[name] : undefined;
}

/** 依据当前路由自动展开对应分组 */
function syncOpenKeys() {
  const keys = props.menus
    .filter((menu) => menu.children?.some((child) => route.path.startsWith(child.path)))
    .map((menu) => menu.code);
  if (keys.length) openKeys.value = keys;
}

watch(() => route.path, syncOpenKeys, { immediate: true });
</script>
