import type { ReactNode } from 'react';
import { useAuthStore } from '../stores/auth';

/**
 * 按钮/区块级权限控制：无权限时不渲染。
 * @param props.code 权限码
 * @param props.children 子节点
 */
export default function Permission({ code, children }: { code?: string | string[]; children: ReactNode }): ReactNode {
  const hasPermission = useAuthStore((state) => state.hasPermission);
  return hasPermission(code) ? children : null;
}
