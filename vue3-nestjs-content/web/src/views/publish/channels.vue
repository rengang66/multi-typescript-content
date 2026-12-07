<template>
  <div class="page-container">
    <div class="page-card">
      <div class="table-toolbar">
        <div class="toolbar-left">
          <span class="panel-title">发布渠道</span>
          <span class="form-tip">启用的渠道会在发布内容时参与分发</span>
        </div>
        <div class="toolbar-right">
          <a-button :loading="loading" @click="load">刷新</a-button>
        </div>
      </div>
      <a-spin :spinning="loading">
        <a-empty v-if="!channels.length && !loading" description="暂无渠道配置" />
        <a-row v-else :gutter="[16, 16]">
          <a-col v-for="channel in channels" :key="channel.code" :xs="24" :md="12" :xl="8">
            <a-card size="small" class="channel-card">
              <template #title>
                <span class="channel-name">{{ channel.name }}</span>
                <a-tag class="code-tag">{{ channel.code }}</a-tag>
              </template>
              <template #extra>
                <a-switch
                  v-perm="'channel:manage'"
                  :checked="channel.enabled"
                  :loading="savingCode === channel.code"
                  checked-children="启用"
                  un-checked-children="停用"
                  @change="handleToggle(channel, $event)"
                />
              </template>

              <div class="channel-status">
                <StatusTag :status="channel.enabled ? 'ACTIVE' : 'DISABLED'" />
              </div>

              <a-form v-if="channel.code === 'THIRD'" layout="vertical" class="third-form">
                <a-form-item label="回调地址（callbackUrl）">
                  <a-input v-model:value="thirdConfig.callbackUrl" placeholder="https://example.com/hooks/publish" allow-clear />
                </a-form-item>
                <a-form-item label="鉴权 Token">
                  <a-input-password v-model:value="thirdConfig.token" placeholder="回调时携带的 Bearer Token" />
                </a-form-item>
                <a-button
                  v-perm="'channel:manage'"
                  type="primary"
                  :loading="savingCode === 'THIRD'"
                  @click="saveThirdConfig"
                >
                  保存配置
                </a-button>
              </a-form>

              <a-alert
                v-else
                type="info"
                show-icon
                class="channel-alert"
                message="该渠道由内置适配器处理，无需额外配置"
                description="如需调整分发行为，请修改服务端渠道适配器实现。"
              />

              <div class="config-block">
                <div class="form-tip">当前配置</div>
                <pre class="config-json">{{ prettyConfig(channel.config) }}</pre>
              </div>
            </a-card>
          </a-col>
        </a-row>
      </a-spin>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { message } from 'ant-design-vue';
import StatusTag from '@/components/StatusTag.vue';
import { fetchChannels, updateChannel } from '@/api/publish';

const loading = ref(false);
const savingCode = ref('');
const channels = ref<Array<Record<string, any>>>([]);

/** 第三方渠道可编辑配置 */
const thirdConfig = reactive({ callbackUrl: '', token: '' });

/**
 * 解析渠道配置 JSON 字符串。
 * @param raw 配置 JSON 文本
 */
function parseConfig(raw?: string | null): Record<string, any> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, any>) : {};
  } catch {
    return {};
  }
}

/**
 * 把配置格式化展示为只读 JSON。
 * @param raw 配置 JSON 文本
 */
function prettyConfig(raw?: string | null) {
  const config = parseConfig(raw);
  return Object.keys(config).length ? JSON.stringify(config, null, 2) : '未配置';
}

/**
 * 加载渠道列表并回填第三方配置。
 */
async function load() {
  loading.value = true;
  try {
    channels.value = (await fetchChannels()) ?? [];
    const third = channels.value.find((item) => item.code === 'THIRD');
    const config = parseConfig(third?.config);
    thirdConfig.callbackUrl = String(config.callbackUrl ?? '');
    thirdConfig.token = String(config.token ?? '');
  } finally {
    loading.value = false;
  }
}

/**
 * 切换渠道启用状态。
 * @param channel 渠道配置
 * @param checked 开关状态
 */
async function handleToggle(channel: Record<string, any>, checked: unknown) {
  const enabled = Boolean(checked);
  savingCode.value = String(channel.code);
  try {
    await updateChannel(String(channel.code), { enabled });
    message.success(`渠道「${channel.name}」已${enabled ? '启用' : '停用'}`);
    await load();
  } catch {
    await load();
  } finally {
    savingCode.value = '';
  }
}

/**
 * 保存第三方渠道配置（回调地址 + Token）。
 */
async function saveThirdConfig() {
  if (!thirdConfig.callbackUrl.trim()) {
    message.warning('请填写回调地址');
    return;
  }
  savingCode.value = 'THIRD';
  try {
    await updateChannel('THIRD', {
      config: { callbackUrl: thirdConfig.callbackUrl.trim(), token: thirdConfig.token.trim() },
    });
    message.success('第三方渠道配置已保存');
    await load();
  } finally {
    savingCode.value = '';
  }
}

onMounted(load);
</script>

<style scoped>
.panel-title {
  font-size: 15px;
  font-weight: 600;
}
.channel-card {
  height: 100%;
}
.channel-name {
  font-weight: 600;
}
.code-tag {
  margin-left: 8px;
}
.channel-status {
  margin-bottom: 12px;
}
.channel-alert {
  margin-bottom: 12px;
}
.third-form {
  margin-bottom: 8px;
}
.config-block {
  margin-top: 8px;
}
.config-json {
  margin: 4px 0 0;
  padding: 8px;
  max-height: 140px;
  overflow: auto;
  background: #fafafa;
  border: 1px solid #f0f0f0;
  border-radius: 6px;
  font-size: 12px;
  color: rgba(0, 0, 0, 0.65);
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
