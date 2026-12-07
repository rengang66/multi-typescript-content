import { defineStore } from 'pinia';
import type { MenuNode } from '@/api/auth';

/** 权限 store：后端过滤后的菜单树 */
export const usePermissionStore = defineStore('permission', {
  state: () => ({
    menus: [] as MenuNode[],
    routesReady: false,
  }),
  actions: {
    /**
     * 设置菜单并标记路由已注入。
     * @param menus 菜单树
     */
    setMenus(menus: MenuNode[]) {
      this.menus = menus;
      this.routesReady = true;
    },
    /** 清空菜单 */
    reset() {
      this.menus = [];
      this.routesReady = false;
    },
  },
});
