import { create } from 'zustand';
import { authApi, type AuthUser } from '../api';

/** 会话状态 */
interface AuthState {
  token: string | null;
  user: AuthUser | null;
  mustChangePassword: boolean;
  ready: boolean;
  setSession: (payload: { accessToken: string; user: AuthUser; mustChangePassword?: boolean }) => void;
  setToken: (token: string) => void;
  setUser: (user: AuthUser) => void;
  clear: () => void;
  bootstrap: () => Promise<void>;
  hasPermission: (code?: string | string[]) => boolean;
}

/**
 * 认证状态：Access Token 仅存内存（XSS 防护），刷新依赖 HttpOnly Cookie。
 */
export const useAuthStore = create<AuthState>((set, get) => ({
  token: null,
  user: null,
  mustChangePassword: false,
  ready: false,
  setSession: ({ accessToken, user, mustChangePassword }) =>
    set({ token: accessToken, user, mustChangePassword: mustChangePassword ?? false, ready: true }),
  setToken: (token) => set({ token }),
  setUser: (user) => set({ user }),
  clear: () => set({ token: null, user: null, mustChangePassword: false, ready: true }),
  bootstrap: async () => {
    try {
      const session = await authApi.refresh();
      set({
        token: session.accessToken,
        user: session.user,
        mustChangePassword: session.mustChangePassword,
        ready: true,
      });
    } catch {
      set({ token: null, user: null, ready: true });
    }
  },
  hasPermission: (code) => {
    if (!code) return true;
    const permissions = get().user?.permissions ?? [];
    if (permissions.includes('*')) return true;
    const required = Array.isArray(code) ? code : [code];
    return required.every((item) => permissions.includes(item));
  },
}));
