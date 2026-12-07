import { del, get, post, put } from '@/utils/request';
import type { PageResult } from './types';

/** 登录参数 */
export interface LoginParams {
  username: string;
  password: string;
  captchaId: string;
  captcha: string;
}

/** 登录返回 */
export interface LoginResult {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: { id: string; username: string; nickname?: string | null; avatar?: string | null };
}

/** 个人权限上下文 */
export interface ProfileResult {
  user: {
    id: string;
    username: string;
    nickname?: string | null;
    email?: string | null;
    phone?: string | null;
    avatar?: string | null;
    department?: string | null;
  };
  roles: Array<{ code: string; name: string; dataScope: string }>;
  permissions: string[];
  menus: MenuNode[];
  dataScope: string;
  siteIds: string[];
  categoryIds: string[];
}

/** 菜单节点 */
export interface MenuNode {
  code: string;
  name: string;
  path: string;
  component: string;
  icon?: string;
  hidden?: boolean;
  children?: MenuNode[];
}

/** 获取验证码 */
export function fetchCaptcha() {
  return get<{ captchaId: string; svg: string }>('/auth/captcha');
}

/** 登录 */
export function login(data: LoginParams) {
  return post<LoginResult>('/auth/login', data);
}

/** 登出 */
export function logout(refreshToken: string) {
  return post('/auth/logout', { refreshToken });
}

/** 获取个人权限上下文 */
export function fetchProfile() {
  return get<ProfileResult>('/auth/profile');
}

/** 刷新令牌 */
export function refreshToken(refreshTokenValue: string) {
  return post<{ accessToken: string; refreshToken: string }>('/auth/refresh', { refreshToken: refreshTokenValue });
}

/** 用户分页（系统管理） */
export function fetchUsers(params: Record<string, unknown>) {
  return get<PageResult<Record<string, any>>>('/users', params);
}

/** 新建用户 */
export function createUser(data: Record<string, unknown>) {
  return post('/users', data);
}

/** 更新用户 */
export function updateUser(id: string, data: Record<string, unknown>) {
  return put(`/users/${id}`, data);
}

/** 删除用户 */
export function deleteUser(id: string) {
  return del(`/users/${id}`);
}

/** 重置密码 */
export function resetUserPassword(id: string, password: string) {
  return put(`/users/${id}/password`, { password });
}

/** 角色列表 */
export function fetchRoles() {
  return get<Array<Record<string, any>>>('/roles');
}

/** 新建角色 */
export function createRole(data: Record<string, unknown>) {
  return post('/roles', data);
}

/** 更新角色 */
export function updateRole(id: string, data: Record<string, unknown>) {
  return put(`/roles/${id}`, data);
}

/** 删除角色 */
export function deleteRole(id: string) {
  return del(`/roles/${id}`);
}

/** 分配角色权限 */
export function assignRolePermissions(id: string, permissionIds: string[]) {
  return put(`/roles/${id}/permissions`, { permissionIds });
}
