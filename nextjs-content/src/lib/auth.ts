import NextAuth from 'next-auth'
import Credentials from 'next-auth/providers/credentials'
import authConfig from '../auth.config'
import { prisma } from './db'
import { verifyCredentials } from '@/server/services/user.service'

/** Auth.js v5：Credentials + JWT，会话 8 小时滑动续期 */
export const { handlers, auth, signIn, signOut, unstable_update } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: {
        username: { label: '用户名', type: 'text' },
        password: { label: '密码', type: 'password' }
      },
      /**
       * 校验账号密码：委托 user.service（含状态/软删除校验）
       */
      async authorize(credentials) {
        const username = typeof credentials?.username === 'string' ? credentials.username : ''
        const password = typeof credentials?.password === 'string' ? credentials.password : ''
        if (!username || !password) return null
        const user = await verifyCredentials(username, password)
        if (!user) return null
        return { id: user.id, name: user.username, mustChangePwd: user.mustChangePwd }
      }
    })
  ],
  callbacks: {
    ...authConfig.callbacks,
    /**
     * 写入用户 ID 与首登改密标记
     * Auth.js 会过滤 authorize 返回的自定义字段，因此首登标记以数据库为准
     */
    async jwt({ token, user, trigger, session }) {
      if (user) {
        token.uid = user.id
        const dbUser = await prisma.user.findUnique({
          where: { id: user.id },
          select: { mustChangePwd: true }
        })
        token.mustChangePwd = dbUser?.mustChangePwd ?? false
      }
      if (trigger === 'update' && session) {
        const nextValue = (session.user as { mustChangePwd?: unknown } | undefined)?.mustChangePwd
        if (typeof nextValue === 'boolean') token.mustChangePwd = nextValue
      }
      return token
    }
  }
})
