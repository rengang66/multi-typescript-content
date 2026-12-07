<template>
  <div class="page-container openapi-page">
    <a-card :bordered="false" class="page-card">
      <a-alert
        type="info"
        show-icon
        message="开放 API 概览"
        description="开放 API 面向第三方系统，通过 appKey + appSecret 的 HMAC-SHA256 签名鉴权（无需登录态）。所有接口以 /open 为前缀，返回统一的 { code, message, data } 结构。"
        class="section"
      />

      <a-descriptions bordered size="small" :column="2" class="section">
        <a-descriptions-item label="演示 appKey">cms-demo-app</a-descriptions-item>
        <a-descriptions-item label="appSecret">在 Seed 中配置（server/prisma/seed.ts），生产环境请务必更换</a-descriptions-item>
        <a-descriptions-item label="签名算法">X-Sign = HMAC-SHA256(appSecret, appKey + "\n" + timestamp)，输出小写 hex</a-descriptions-item>
        <a-descriptions-item label="时间窗口">±300 秒（服务端 openApiTimeWindow 配置）</a-descriptions-item>
        <a-descriptions-item label="限流">按 appKey 每分钟限流，演示应用为 60 次/分钟</a-descriptions-item>
        <a-descriptions-item label="字符编码">UTF-8，时间戳为秒级 Unix 时间戳</a-descriptions-item>
      </a-descriptions>
    </a-card>

    <!-- 签名规则与请求头 -->
    <a-card :bordered="false" class="page-card section-card" title="签名规则">
      <pre class="code-block">X-Sign = HMAC-SHA256(appSecret, appKey + "\n" + timestamp)</pre>
      <a-table
        :columns="headerColumns"
        :data-source="headerRows"
        :pagination="false"
        size="small"
        row-key="name"
        class="section"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.dataIndex === 'name'">
            <a-tag color="blue">{{ record.name }}</a-tag>
          </template>
          <template v-else-if="column.dataIndex === 'required'">
            <a-tag v-if="record.required" color="red">必填</a-tag>
            <a-tag v-else>可选</a-tag>
          </template>
          <template v-else-if="column.dataIndex === 'desc'">
            <span class="text-muted">{{ record.desc }}</span>
          </template>
        </template>
      </a-table>
    </a-card>

    <!-- 请求示例 -->
    <a-card :bordered="false" class="page-card section-card" title="请求示例">
      <div class="code-header">
        <span>curl（先计算签名再发起请求）</span>
        <a-button size="small" type="primary" ghost @click="copyText(curlExample, 'curl 示例')">
          <CopyOutlined />
          复制示例
        </a-button>
      </div>
      <pre class="code-block">{{ curlExample }}</pre>

      <div class="code-header">
        <span>Node.js 签名片段</span>
        <a-button size="small" @click="copyText(nodeExample, 'Node.js 示例')">
          <CopyOutlined />
          复制示例
        </a-button>
      </div>
      <pre class="code-block">{{ nodeExample }}</pre>
    </a-card>

    <!-- 接口清单 -->
    <a-card :bordered="false" class="page-card section-card" title="接口清单">
      <a-table :columns="apiColumns" :data-source="apiRows" :pagination="false" size="middle" row-key="path">
        <template #bodyCell="{ column, record }">
          <template v-if="column.dataIndex === 'method'">
            <a-tag :color="record.method === 'GET' ? 'green' : 'processing'">{{ record.method }}</a-tag>
          </template>
          <template v-else-if="column.dataIndex === 'path'">
            <span class="code-inline">{{ record.path }}</span>
          </template>
          <template v-else-if="column.dataIndex === 'params'">
            <span class="text-muted">{{ record.params }}</span>
          </template>
        </template>
      </a-table>
      <div class="form-tip section">
        注意：开放 API 仅返回已发布内容；上传接口单文件上限 20MB，媒体文件最终仍受系统上传配置（类型白名单、大小限制）约束。
      </div>
    </a-card>
  </div>
</template>

<script setup lang="ts">
import { message } from 'ant-design-vue';
import { CopyOutlined } from '@ant-design/icons-vue';

/** 请求头表格列 */
const headerColumns: Array<Record<string, any>> = [
  { title: '请求头', dataIndex: 'name', key: 'name', width: 160 },
  { title: '是否必填', dataIndex: 'required', key: 'required', width: 100 },
  { title: '说明', dataIndex: 'desc', key: 'desc' },
];

/** 请求头说明数据 */
const headerRows = [
  { name: 'X-App-Key', required: true, desc: '应用 Key，演示值为 cms-demo-app' },
  { name: 'X-Timestamp', required: true, desc: '秒级 Unix 时间戳，与服务端时间偏差不得超过 300 秒' },
  { name: 'X-Sign', required: true, desc: 'HMAC-SHA256(appSecret, appKey + "\\n" + timestamp) 的小写 hex 值' },
];

/** 接口清单列 */
const apiColumns: Array<Record<string, any>> = [
  { title: '方法', dataIndex: 'method', key: 'method', width: 100 },
  { title: '路径', dataIndex: 'path', key: 'path', width: 240 },
  { title: '说明', dataIndex: 'desc', key: 'desc', width: 220 },
  { title: '参数', dataIndex: 'params', key: 'params' },
];

/** 接口清单数据 */
const apiRows = [
  {
    method: 'GET',
    path: '/open/contents',
    desc: '查询已发布内容',
    params: 'query: page、pageSize、keyword、categoryId',
  },
  {
    method: 'POST',
    path: '/open/publish-callback',
    desc: '第三方发布结果回调',
    params: 'body: contentId、channel、status（SUCCESS/其他视为失败）、message',
  },
  {
    method: 'POST',
    path: '/open/sync',
    desc: '增量同步已发布内容',
    params: 'body: since（ISO 时间，可选），最多返回 500 条',
  },
  {
    method: 'POST',
    path: '/open/upload',
    desc: '上传文件到媒体库',
    params: 'multipart/form-data: file（最大 20MB）',
  },
];

/** curl 示例文本 */
const curlExample = `APP_KEY="cms-demo-app"
# appSecret 在 server/prisma/seed.ts 中配置，生产环境请替换
APP_SECRET="<在 Seed 中配置的 appSecret>"
TS=$(date +%s)
SIGN=$(printf "%s\\n%s" "$APP_KEY" "$TS" | openssl dgst -sha256 -hmac "$APP_SECRET" | awk '{print $2}')

curl -s "https://your-domain/api/open/contents?page=1&pageSize=10" \\
  -H "X-App-Key: $APP_KEY" \\
  -H "X-Timestamp: $TS" \\
  -H "X-Sign: $SIGN"

# 上传文件
curl -s -X POST "https://your-domain/api/open/upload" \\
  -H "X-App-Key: $APP_KEY" \\
  -H "X-Timestamp: $TS" \\
  -H "X-Sign: $SIGN" \\
  -F "file=@./demo.png"`;

/** Node.js 示例文本 */
const nodeExample = `import { createHmac } from 'node:crypto';

const appKey = 'cms-demo-app';
const appSecret = process.env.OPEN_API_SECRET; // 与 Seed 中 appSecret 一致
const timestamp = String(Math.floor(Date.now() / 1000));
const sign = createHmac('sha256', appSecret)
  .update(\`\${appKey}\\n\${timestamp}\`)
  .digest('hex');

const response = await fetch('https://your-domain/api/open/contents?page=1&pageSize=10', {
  headers: { 'X-App-Key': appKey, 'X-Timestamp': timestamp, 'X-Sign': sign },
});
console.log(await response.json());`;

/**
 * 复制文本到剪贴板（非安全上下文降级为 execCommand）。
 * @param text 待复制的文本
 * @param label 提示用的名称
 */
async function copyText(text: string, label: string) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      message.success(`${label} 已复制`);
      return;
    }
  } catch {
    // 剪贴板 API 不可用时走降级方案
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  const ok = document.execCommand('copy');
  document.body.removeChild(textarea);
  if (ok) message.success(`${label} 已复制`);
  else message.error('复制失败，请手动选择文本复制');
}
</script>

<style scoped>
.section {
  margin-bottom: 12px;
}
.section-card {
  margin-top: 12px;
}
.code-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 8px 0;
  font-weight: 500;
}
.code-block {
  margin: 0 0 12px;
  padding: 12px;
  background: #1f1f1f;
  color: #d4d4d4;
  border-radius: 6px;
  font-family: Menlo, Consolas, monospace;
  font-size: 12px;
  line-height: 1.7;
  white-space: pre-wrap;
  word-break: break-all;
}
.code-inline {
  font-family: Menlo, Consolas, monospace;
  font-size: 13px;
}
</style>
