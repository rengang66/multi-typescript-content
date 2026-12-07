import type { App } from 'vue';
import { useAuthStore } from '@/stores/auth';

/**
 * v-perm 指令：无权限时移除元素（仅展示控制，后端仍强校验）。
 * @param app Vue 应用实例
 */
export function setupPermissionDirective(app: App): void {
  app.directive('perm', {
    mounted(el: HTMLElement, binding: { value?: string | string[] }) {
      const auth = useAuthStore();
      const required = Array.isArray(binding.value) ? binding.value : binding.value ? [binding.value] : [];
      if (!required.length) return;
      const allowed = required.some((code) => auth.hasPerm(code));
      if (!allowed) {
        el.parentNode?.removeChild(el);
      }
    },
  });
}
