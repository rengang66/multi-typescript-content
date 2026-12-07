import type { Content } from '@prisma/client'
import { prisma } from '@/lib/db'
import { NotFoundError, StateError } from '@/lib/errors'
import { getConfig } from '@/lib/config'
import { type Channel } from '@/lib/validators/enums'
import { logOp } from './log.service'
import { getContentForPublish, transitionStatus } from './content.service'
import type { DbClient } from './types'

export interface ChannelResult {
  ok: boolean
  message?: string
}

/** 渠道适配器：单机阶段只做记录与回调，真实分发由站点通过开放 API 拉取 */
export interface ChannelAdapter {
  channel: Channel
  publish(content: Content): Promise<ChannelResult>
  offline(content: Content): Promise<ChannelResult>
}

/** 默认适配器：写 PublishRecord 视为成功（真实接入时替换实现） */
function createDefaultAdapter(channel: Channel): ChannelAdapter {
  return {
    channel,
    async publish(content) {
      return { ok: true, message: `${channel} 发布成功（${content.title}）` }
    },
    async offline(content) {
      return { ok: true, message: `${channel} 下线成功（${content.title}）` }
    }
  }
}

const adapters: Record<Channel, ChannelAdapter> = {
  WEB: createDefaultAdapter('WEB'),
  APP: createDefaultAdapter('APP'),
  MINI: createDefaultAdapter('MINI'),
  H5: createDefaultAdapter('H5')
}

/** 读取目标渠道：显式指定 > 系统配置默认 */
async function resolveChannels(channels?: Channel[]): Promise<Channel[]> {
  if (channels && channels.length > 0) return [...new Set(channels)]
  const configured = await getConfig<Channel[]>('publish.defaultChannels')
  return configured.length > 0 ? configured : ['WEB', 'APP']
}

export interface PublishOutcome {
  published: boolean
  failedChannels: string[]
  messages: { channel: string; ok: boolean; message?: string }[]
}

/**
 * 立即发布：逐渠道执行，全部成功才置 PUBLISHED
 */
export async function publishNow(contentId: string, userId: string, channels?: Channel[]): Promise<PublishOutcome> {
  const content = await getContentForPublish(contentId)
  if (content.status === 'PUBLISHED') {
    return { published: true, failedChannels: [], messages: [{ channel: 'ALL', ok: true, message: '内容已发布' }] }
  }
  if (!['APPROVED', 'OFFLINE'].includes(content.status)) {
    throw new StateError('仅审核通过或已下线的内容可发布')
  }

  const targets = await resolveChannels(channels)
  const results = await Promise.all(
    targets.map(async (channel) => {
      const result = await adapters[channel].publish(content)
      return { channel, ...result }
    })
  )
  const failed = results.filter((r) => !r.ok)

  await prisma.$transaction(async (tx) => {
    await tx.publishRecord.createMany({
      data: results.map((r) => ({
        contentId,
        channel: r.channel,
        action: 'PUBLISH',
        status: r.ok ? 'SUCCESS' : 'FAILED',
        message: r.message ?? null,
        operator: userId
      }))
    })

    if (failed.length === 0) {
      if (content.status === 'OFFLINE') {
        await transitionStatus(tx, contentId, 'APPROVED', { userId, allowFrom: ['OFFLINE'] })
      }
      await transitionStatus(tx, contentId, 'PUBLISHED', {
        userId,
        allowFrom: ['APPROVED'],
        data: { publishedAt: new Date() }
      })
    }
    await logOp(tx, {
      userId,
      action: 'content.publish',
      targetType: 'Content',
      targetId: contentId,
      after: { channels: targets, failed: failed.map((f) => f.channel) }
    })
  })

  return {
    published: failed.length === 0,
    failedChannels: failed.map((f) => f.channel),
    messages: results
  }
}

/** 设置定时发布时间（由 worker 扫描生成发布任务） */
export async function schedulePublish(contentId: string, publishAt: Date, userId: string): Promise<void> {
  const content = await getContentForPublish(contentId)
  if (!['DRAFT', 'PENDING', 'APPROVED', 'OFFLINE'].includes(content.status)) {
    throw new StateError('当前状态不可设置定时发布')
  }
  await prisma.$transaction(async (tx) => {
    await tx.content.update({
      where: { id: contentId },
      data: { publishAt, updatedBy: userId }
    })
    await logOp(tx, {
      userId,
      action: 'content.schedulePublish',
      targetType: 'Content',
      targetId: contentId,
      after: { publishAt }
    })
  })
}

/** 下线：逐渠道执行，全部成功才置 OFFLINE */
export async function offline(contentId: string, userId: string): Promise<PublishOutcome> {
  const content = await getContentForPublish(contentId)
  if (content.status !== 'PUBLISHED') throw new StateError('仅已发布内容可下线')

  const targets = await resolveChannels()
  const results = await Promise.all(
    targets.map(async (channel) => {
      const result = await adapters[channel].offline(content)
      return { channel, ...result }
    })
  )
  const failed = results.filter((r) => !r.ok)

  await prisma.$transaction(async (tx) => {
    await tx.publishRecord.createMany({
      data: results.map((r) => ({
        contentId,
        channel: r.channel,
        action: 'OFFLINE',
        status: r.ok ? 'SUCCESS' : 'FAILED',
        message: r.message ?? null,
        operator: userId
      }))
    })
    if (failed.length === 0) {
      await transitionStatus(tx, contentId, 'OFFLINE', { userId, allowFrom: ['PUBLISHED'] })
    }
    await logOp(tx, {
      userId,
      action: 'content.offline',
      targetType: 'Content',
      targetId: contentId,
      after: { channels: targets, failed: failed.map((f) => f.channel) }
    })
  })

  return {
    published: failed.length === 0,
    failedChannels: failed.map((f) => f.channel),
    messages: results
  }
}

/** 重试失败渠道（基于最近一次发布记录） */
export async function retryFailed(contentId: string, userId: string): Promise<PublishOutcome> {
  const records = await prisma.publishRecord.findMany({
    where: { contentId, status: 'FAILED' },
    orderBy: { createdAt: 'desc' },
    take: 20
  })
  if (records.length === 0) throw new StateError('没有需要重试的失败渠道')
  const channels = [...new Set(records.map((r) => r.channel))] as Channel[]
  return publishNow(contentId, userId, channels)
}

/** 创建异步任务（dedupeKey 幂等，重复创建返回 0） */
async function ensureTask(type: string, contentId: string, at: Date | null, payload: unknown): Promise<number> {
  const dedupeKey = `${type}:${contentId}:${(at ?? new Date()).getTime()}`
  try {
    await prisma.task.create({
      data: { type, payload: JSON.stringify(payload), dedupeKey }
    })
    return 1
  } catch {
    return 0
  }
}

/** 扫描到期内容并生成发布/下线任务（worker 每分钟调用） */
export async function generateScheduledTasks(): Promise<number> {
  const now = new Date()
  const toPublish = await prisma.content.findMany({
    where: { status: 'APPROVED', deletedAt: null, publishAt: { lte: now } },
    select: { id: true, publishAt: true }
  })
  const toOffline = await prisma.content.findMany({
    where: { status: 'PUBLISHED', deletedAt: null, offlineAt: { lte: now } },
    select: { id: true, offlineAt: true }
  })

  let created = 0
  for (const content of toPublish) {
    created += await ensureTask('PUBLISH', content.id, content.publishAt, { contentId: content.id })
  }
  for (const content of toOffline) {
    created += await ensureTask('OFFLINE', content.id, content.offlineAt, { contentId: content.id })
  }
  return created
}

/** 消费待执行任务（失败最多重试 3 次，指数退避） */
export async function processPendingTasks(limit = 20): Promise<number> {
  const tasks = await prisma.task.findMany({
    where: { status: 'PENDING', runAt: { lte: new Date() } },
    orderBy: { runAt: 'asc' },
    take: limit
  })

  let processed = 0
  for (const task of tasks) {
    const claimed = await prisma.task.updateMany({
      where: { id: task.id, status: 'PENDING' },
      data: { status: 'RUNNING' }
    })
    if (claimed.count === 0) continue

    try {
      const payload = JSON.parse(task.payload) as { contentId: string }
      if (task.type === 'PUBLISH') {
        const outcome = await publishNow(payload.contentId, 'system')
        if (!outcome.published) throw new StateError(`渠道失败：${outcome.failedChannels.join(',')}`)
      } else if (task.type === 'OFFLINE') {
        const outcome = await offline(payload.contentId, 'system')
        if (!outcome.published) throw new StateError(`渠道失败：${outcome.failedChannels.join(',')}`)
      }
      await prisma.task.update({ where: { id: task.id }, data: { status: 'DONE' } })
      processed += 1
    } catch (error) {
      const retryCount = task.retryCount + 1
      const message = error instanceof Error ? error.message : String(error)
      if (retryCount >= 3) {
        await prisma.task.update({
          where: { id: task.id },
          data: { status: 'FAILED', retryCount, lastError: message }
        })
      } else {
        await prisma.task.update({
          where: { id: task.id },
          data: {
            status: 'PENDING',
            retryCount,
            lastError: message,
            runAt: new Date(Date.now() + 2 ** retryCount * 60 * 1000)
          }
        })
      }
    }
  }
  return processed
}

/** 构造任务（供测试注入 DbClient，保持接口稳定） */
export type PublishDb = DbClient
