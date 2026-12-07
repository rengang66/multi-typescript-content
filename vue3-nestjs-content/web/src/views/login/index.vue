<template>
  <div class="login-page">
    <div class="login-card">
      <div class="login-title">
        <h2>内容管理系统</h2>
        <p>内容生产 · 审核 · 多渠道发布</p>
      </div>
      <a-form :model="form" layout="vertical" @finish="handleSubmit">
        <a-form-item name="username" :rules="[{ required: true, message: '请输入用户名' }]">
          <a-input v-model:value="form.username" size="large" placeholder="用户名" allow-clear>
            <template #prefix><UserOutlined /></template>
          </a-input>
        </a-form-item>
        <a-form-item name="password" :rules="[{ required: true, message: '请输入密码' }]">
          <a-input-password v-model:value="form.password" size="large" placeholder="密码">
            <template #prefix><LockOutlined /></template>
          </a-input-password>
        </a-form-item>
        <a-form-item name="captcha" :rules="[{ required: true, message: '请输入验证码' }]">
          <div class="captcha-row">
            <a-input v-model:value="form.captcha" size="large" placeholder="验证码" allow-clear>
              <template #prefix><SafetyOutlined /></template>
            </a-input>
            <div class="captcha-img" title="点击刷新" @click="loadCaptcha">
              <span v-if="!captchaSvg" class="text-muted">加载中</span>
              <span v-else v-html="captchaSvg" />
            </div>
          </div>
        </a-form-item>
        <a-button type="primary" html-type="submit" size="large" block :loading="loading">登录</a-button>
        <p class="login-tip">默认账号：admin / Admin@123</p>
      </a-form>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { message } from 'ant-design-vue';
import { LockOutlined, SafetyOutlined, UserOutlined } from '@ant-design/icons-vue';
import { fetchCaptcha } from '@/api/auth';
import { useAuthStore } from '@/stores/auth';
import { usePermissionStore } from '@/stores/permission';

const router = useRouter();
const route = useRoute();
const auth = useAuthStore();
const permission = usePermissionStore();

const loading = ref(false);
const captchaSvg = ref('');
const form = reactive({ username: 'admin', password: 'Admin@123', captchaId: '', captcha: '' });

/** 刷新图形验证码 */
async function loadCaptcha() {
  try {
    const result = await fetchCaptcha();
    captchaSvg.value = result.svg;
    form.captchaId = result.captchaId;
    form.captcha = '';
  } catch {
    captchaSvg.value = '';
  }
}

/** 提交登录 */
async function handleSubmit() {
  loading.value = true;
  try {
    await auth.login({ ...form });
    permission.reset();
    message.success('登录成功');
    const redirect = String(route.query.redirect ?? '/dashboard');
    router.replace(redirect);
  } catch {
    await loadCaptcha();
  } finally {
    loading.value = false;
  }
}

onMounted(loadCaptcha);
</script>

<style scoped>
.login-page {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
  background: linear-gradient(135deg, #1f3a8a 0%, #1677ff 55%, #69b1ff 100%);
}
.login-card {
  width: 380px;
  padding: 36px 32px;
  background: #fff;
  border-radius: 12px;
  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.18);
}
.login-title {
  text-align: center;
  margin-bottom: 24px;
}
.login-title h2 {
  margin: 0 0 6px;
}
.login-title p {
  margin: 0;
  color: rgba(0, 0, 0, 0.45);
  font-size: 13px;
}
.captcha-row {
  display: flex;
  gap: 10px;
  align-items: center;
}
.captcha-img {
  width: 120px;
  height: 40px;
  flex-shrink: 0;
  border: 1px solid #d9d9d9;
  border-radius: 6px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  overflow: hidden;
  background: #fafafa;
}
.captcha-img :deep(svg) {
  width: 100%;
  height: 100%;
}
.login-tip {
  margin-top: 14px;
  text-align: center;
  color: rgba(0, 0, 0, 0.45);
  font-size: 12px;
}
</style>
