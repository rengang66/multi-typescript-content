<template>
  <div class="preview-frame">
    <div class="preview-toolbar">
      <a-radio-group v-model:value="device" size="small" button-style="solid">
        <a-radio-button value="pc">PC</a-radio-button>
        <a-radio-button value="mobile">移动端</a-radio-button>
      </a-radio-group>
    </div>
    <div class="preview-canvas" :class="device">
      <iframe :srcdoc="srcdoc" title="内容预览" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';

/** 组件属性 */
const props = defineProps<{ title?: string; body?: string; bodyFormat?: string }>();
const device = ref<'pc' | 'mobile'>('pc');

/** 组装预览 HTML（iframe 沙箱隔离样式） */
const srcdoc = computed(() => {
  const content = props.bodyFormat === 'MARKDOWN' ? props.body ?? '' : props.body ?? '';
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    body{font-family:-apple-system,'PingFang SC','Microsoft YaHei',sans-serif;line-height:1.75;padding:24px;color:#222;max-width:860px;margin:0 auto}
    img{max-width:100%}h1{font-size:28px}
  </style></head><body><h1>${props.title ?? ''}</h1>${content}</body></html>`;
});
</script>

<style scoped>
.preview-toolbar {
  margin-bottom: 12px;
}
.preview-canvas {
  margin: 0 auto;
  background: #fff;
  border: 1px solid #f0f0f0;
  border-radius: 8px;
  overflow: hidden;
  transition: width 0.2s;
}
.preview-canvas.pc {
  width: 100%;
  max-width: 900px;
}
.preview-canvas.mobile {
  width: 390px;
}
.preview-canvas iframe {
  width: 100%;
  height: 640px;
  border: 0;
  background: #fff;
}
</style>
