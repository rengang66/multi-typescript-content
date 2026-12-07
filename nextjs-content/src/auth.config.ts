import type { NextAuthConfig } from 'next-auth'

/**
 * Auth.js 基础配置（不引入 Prisma/bcrypt）
 * middleware 使用该配置解码 JWT，避免 Edge Runtime 加载 Node 依赖
 */
const authConfig = {
  trustHost: true,
  pages: { signIn: '/login' },
  session: {
    strategy: 'jwt',
    maxAge: 8 * 60 * 60,
    updateAge: 60 * 60
  },
  jwt: { maxAge: 8 * 60 * 60 },
  providers: [],
  callbacks: {
    /** middleware 与业务共用：从 JWT 还原 session.user 的扩展字段 */
    session({ session, token }) {
      if (session.user) {
        session.user.id = String(token.uid ?? '')
        session.user.mustChangePwd = Boolean(token.mustChangePwd)
      }
      return session
    }
  }
} satisfies NextAuthConfig

export default authConfig
