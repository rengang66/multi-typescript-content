import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient
  prismaPragmaReady?: Promise<void>
}

/** Prisma 单例（禁止在组件中直接引用，仅 Service 层可用） */
export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'production' ? ['error'] : ['warn', 'error']
  })

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma
}

/**
 * 应用 SQLite 关键 PRAGMA（WAL / 外键 / 忙等待）
 * 构建阶段跳过，避免在无数据库文件时阻塞 next build
 */
async function applyPragmas(): Promise<void> {
  if (process.env.NEXT_PHASE === 'phase-production-build') return
  try {
    // journal_mode 与 busy_timeout 会返回结果行，必须用 $queryRawUnsafe 执行
    await prisma.$queryRawUnsafe('PRAGMA journal_mode=WAL;')
    await prisma.$executeRawUnsafe('PRAGMA foreign_keys=ON;')
    await prisma.$queryRawUnsafe('PRAGMA busy_timeout=5000;')
  } catch {
    // 数据库尚未初始化时不阻断进程，由 init/seed 负责建库
  }
}

/** 等待 PRAGMA 初始化完成（Service 写操作前可 await） */
export const pragmaReady: Promise<void> = (globalForPrisma.prismaPragmaReady ??= applyPragmas())
