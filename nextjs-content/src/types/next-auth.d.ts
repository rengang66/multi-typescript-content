import type { DefaultSession } from 'next-auth'

declare module 'next-auth' {
  interface Session {
    user: {
      id: string
      mustChangePwd: boolean
    } & DefaultSession['user']
  }

  interface User {
    mustChangePwd?: boolean
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    uid?: string
    mustChangePwd?: boolean
  }
}
