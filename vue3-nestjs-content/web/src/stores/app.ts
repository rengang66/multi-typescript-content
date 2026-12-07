import { defineStore } from 'pinia';

/** 应用 store：侧边栏折叠等全局 UI 状态 */
export const useAppStore = defineStore('app', {
  state: () => ({
    collapsed: false,
  }),
  actions: {
    /** 切换侧边栏折叠 */
    toggleCollapsed() {
      this.collapsed = !this.collapsed;
    },
  },
});
