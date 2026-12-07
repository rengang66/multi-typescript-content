import { defineStore } from 'pinia';
import { fetchProfile, login as loginApi, logout as logoutApi, type LoginParams, type ProfileResult } from '@/api/auth';
import { clearTokens, getAccessToken, getRefreshToken, setTokens } from '@/utils/auth';

/** 认证 store：令牌、个人信息、权限码集合 */
export const useAuthStore = defineStore('auth', {
  state: () => ({
    accessToken: getAccessToken(),
    refreshToken: getRefreshToken(),
    profile: null as ProfileResult | null,
  }),
  getters: {
    /** 是否已登录 */
    isLoggedIn: (state) => Boolean(state.accessToken),
    /** 权限码集合 */
    permissionSet: (state) => new Set(state.profile?.permissions ?? []),
    /** 当前用户展示名 */
    displayName: (state) => state.profile?.user.nickname || state.profile?.user.username || '未登录',
  },
  actions: {
    /**
     * 登录并加载权限上下文。
     * @param params 登录参数
     */
    async login(params: LoginParams) {
      const result = await loginApi(params);
      setTokens(result.accessToken, result.refreshToken);
      this.accessToken = result.accessToken;
      this.refreshToken = result.refreshToken;
      await this.loadProfile();
    },
    /** 拉取个人信息与权限菜单 */
    async loadProfile() {
      this.profile = await fetchProfile();
      return this.profile;
    },
    /**
     * 判断是否具备权限码。
     * @param code 权限码
     */
    hasPerm(code: string) {
      return this.profile?.permissions.includes(code) ?? false;
    },
    /** 登出并清理本地状态 */
    async logout() {
      try {
        if (this.refreshToken) await logoutApi(this.refreshToken);
      } catch {
        // 登出失败不阻塞清理
      }
      this.reset();
    },
    /** 重置登录态 */
    reset() {
      clearTokens();
      this.accessToken = '';
      this.refreshToken = '';
      this.profile = null;
    },
  },
});
