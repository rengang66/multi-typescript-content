import cron from 'node-cron'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { pragmaReady, prisma } from '../src/lib/db'
import { generateScheduledTasks, processPendingTasks } from '../src/server/services/publish.service'
import { remindTimeouts } from '../src/server/services/audit.service'
import { cleanupLogs } from '../src/server/services/log.service'
import { getConfig } from '../src/lib/config'
import { logger } from '../src/lib/logger'

/**
 * 每分钟任务：定时发布/下线、任务消费、审核超时提醒
 */
async function tick(): Promise<void> {
  try {
    await pragmaReady
    const created = await generateScheduledTasks()
    const processed = await processPendingTasks()
    const reminded = await remindTimeouts()
    if (created || processed || reminded) {
      logger.info({ created, processed, reminded }, 'worker tick')
    }
  } catch (error) {
    logger.error({ err: error }, 'worker tick failed')
  }
}

/**
 * 每日维护：清理过期日志 + SQLite 备份（保留 N 天）
 */
async function dailyMaintenance(): Promise<void> {
  try {
    const retentionDays = await getConfig<number>('logs.retentionDays')
    const removed = await cleanupLogs(retentionDays)
    if (removed > 0) logger.info({ removed }, 'operation logs cleaned')

    const backupDays = await getConfig<number>('backup.retentionDays')
    const dir = path.join(process.cwd(), 'backups')
    await fs.mkdir(dir, { recursive: true })
    const now = new Date()
    const pad = (n: number) => String(n).padStart(2, '0')
    const name = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}.db`
    const target = path.join(dir, name).replace(/\\/g, '/')
    await prisma.$executeRawUnsafe(`VACUUM INTO '${target.replace(/'/g, "''")}'`)
    logger.info({ backup: target }, 'database backup completed')

    const files = await fs.readdir(dir)
    const deadline = Date.now() - backupDays * 24 * 60 * 60 * 1000
    for (const file of files) {
      const full = path.join(dir, file)
      const stat = await fs.stat(full)
      if (stat.mtimeMs < deadline) await fs.rm(full, { force: true })
    }
  } catch (error) {
    logger.error({ err: error }, 'daily maintenance failed')
  }
}

/** Worker 入口：web 进程之外的唯一定时任务来源 */
async function main(): Promise<void> {
  await pragmaReady
  logger.info('worker started')

  cron.schedule('* * * * *', () => {
    void tick()
  })
  cron.schedule('0 3 * * *', () => {
    void dailyMaintenance()
  })

  await tick()

  process.on('SIGTERM', async () => {
    logger.info('worker stopping')
    await prisma.$disconnect()
    process.exit(0)
  })
}

main().catch((error) => {
  logger.error({ err: error }, 'worker boot failed')
  process.exit(1)
})
