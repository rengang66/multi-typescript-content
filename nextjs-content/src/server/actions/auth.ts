'use server'

import { signOut } from '@/lib/auth'

/** 退出登录 */
export async function logoutAction() {
  await signOut({ redirectTo: '/login' })
}
