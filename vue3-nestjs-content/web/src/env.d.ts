/// <reference types="vite/client" />

declare module '*.vue' {
  import type { DefineComponent } from 'vue';
  const component: DefineComponent<Record<string, unknown>, Record<string, unknown>, any>;
  export default component;
}

declare module 'vue-cropper' {
  import type { DefineComponent } from 'vue';
  const VueCropper: DefineComponent<Record<string, unknown>, Record<string, unknown>, any>;
  export default VueCropper;
}

declare module '@wangeditor/editor-for-vue' {
  import type { DefineComponent } from 'vue';
  export const Editor: DefineComponent<Record<string, unknown>, Record<string, unknown>, any>;
  export const Toolbar: DefineComponent<Record<string, unknown>, Record<string, unknown>, any>;
}
