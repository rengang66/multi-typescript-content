import { prisma } from '@/lib/db'
import { ForbiddenError, NotFoundError, StateError } from '@/lib/errors'
import { getConfig } from '@/lib/config'
import { dateKey } from '@/lib/utils'
import { transitionStatus } from './content.service'
import { canUserAuditStep, evaluateCurrentStep, resolveWorkflow } from './workflow.service'
import { findUserIdsByRoleCodes, getRoleCodesOfUser } from './user.service'
import { notify, notifyMany } from './notify.service'
import { logOp } from './log.service'
import { publishNow } from './publish.service'

export interface AuditOutcome {
  status: string
  nextStep: number | null
  autoPublish: boolean
}

/**
 * 审核内容：通过（可能推进步骤/终审通过）或驳回
 * 全部逻辑在事务内完成，自动发布在事务提交后触发
 */
export async function auditContent(
  contentId: string,
  userId: string,
  result: 'PASS' | 'REJECT',
  comment?: string
): Promise<AuditOutcome> {
  const outcome = await prisma.$transaction(async (tx) => {
    const content = await tx.content.findFirst({
      where: { id: contentId, deletedAt: null },
      include: { category: true }
    })
    if (!content) throw new NotFoundError('内容不存在')
    if (content.status !== 'PENDING') throw new StateError('仅待审核内容可执行审核操作')

    const workflow = await resolveWorkflow(tx, content.categoryId)
    const current = await evaluateCurrentStep(tx, contentId, workflow)
    if (!current.step) throw new StateError('当前内容已完成全部审核')
    if (!(await canUserAuditStep(userId, current.step))) {
      throw new ForbiddenError('content:article:audit')
    }

    await tx.auditRecord.create({
      data: {
        contentId,
        step: current.step.step,
        auditorId: userId,
        result,
        comment: comment || null
      }
    })

    if (result === 'REJECT') {
      await transitionStatus(tx, contentId, 'REJECTED', { userId, allowFrom: ['PENDING'] })
      await notify(tx, {
        userId: content.createdBy,
        title: '内容被驳回',
        body: `《${content.title}》审核未通过${comment ? `：${comment}` : ''}`,
        type: 'AUDIT',
        link: `/content/${contentId}/edit`
      })
      await logOp(tx, {
        userId,
        action: 'content.audit.reject',
        targetType: 'Content',
        targetId: contentId,
        after: { step: current.step.step, comment: comment ?? null }
      })
      return { status: 'REJECTED', nextStep: null, autoPublish: false } satisfies AuditOutcome
    }

    const after = await evaluateCurrentStep(tx, contentId, workflow)
    if (after.step) {
      const auditors = await findUserIdsByRoleCodes(tx, after.step.roleCodes)
      await notifyMany(
        tx,
        auditors.filter((id) => id !== userId),
        {
          title: '待审核内容（下一步）',
          body: `《${content.title}》已进入第 ${after.step.step} 步审核`,
          type: 'AUDIT',
          link: '/audit'
        }
      )
      await logOp(tx, {
        userId,
        action: 'content.audit.pass',
        targetType: 'Content',
        targetId: contentId,
        after: { step: current.step.step, nextStep: after.step.step }
      })
      return { status: 'PENDING', nextStep: after.step.step, autoPublish: false } satisfies AuditOutcome
    }

    const autoPublish = await getConfig<boolean>('audit.autoPublish')
    await transitionStatus(tx, contentId, 'APPROVED', {
      userId,
      allowFrom: ['PENDING'],
      data: { auditAt: new Date(), auditBy: userId }
    })
    await notify(tx, {
      userId: content.createdBy,
      title: '审核通过',
      body: `《${content.title}》已通过审核`,
      type: 'AUDIT',
      link: `/content/${contentId}/edit`
    })
    await logOp(tx, {
      userId,
      action: 'content.audit.pass',
      targetType: 'Content',
      targetId: contentId,
      after: { step: current.step.step, final: true }
    })
    return { status: 'APPROVED', nextStep: null, autoPublish } satisfies AuditOutcome
  })

  if (outcome.autoPublish) {
    try {
      await publishNow(contentId, userId)
    } catch (error) {
      // 自动发布失败不影响审核结果，等待人工重试
      await logOp(prisma, {
        userId,
        action: 'content.audit.autoPublishFailed',
        targetType: 'Content',
        targetId: contentId,
        after: { error: error instanceof Error ? error.message : String(error) }
      })
    }
  }
  return outcome
}

/** 审核工作台：当前用户角色可处理的待审内容 */
export async function getAuditQueue(userId: string) {
  const roleCodes = await getRoleCodesOfUser(userId)
  const pending = await prisma.content.findMany({
    where: { status: 'PENDING', deletedAt: null },
    include: { category: { select: { id: true, name: true } } },
    orderBy: { submitAt: 'asc' },
    take: 100
  })

  const items: {
    content: (typeof pending)[number]
    step: number
    mode: string
    roleCodes: string[]
  }[] = []

  for (const content of pending) {
    const workflow = await resolveWorkflow(prisma, content.categoryId)
    const evaluation = await evaluateCurrentStep(prisma, content.id, workflow)
    if (!evaluation.step) continue
    if (evaluation.step.roleCodes.some((code) => roleCodes.includes(code))) {
      items.push({
        content,
        step: evaluation.step.step,
        mode: evaluation.step.mode,
        roleCodes: evaluation.step.roleCodes
      })
    }
  }
  return items
}

/** 审核超时提醒：同一内容每天最多提醒一次 */
export async function remindTimeouts(): Promise<number> {
  const defaultTimeout = await getConfig<number>('audit.timeoutHours')
  const pending = await prisma.content.findMany({
    where: { status: 'PENDING', deletedAt: null },
    include: { category: true }
  })

  let sent = 0
  for (const content of pending) {
    const workflow = await resolveWorkflow(prisma, content.categoryId)
    const timeoutHours = workflow?.timeoutHours ?? defaultTimeout
    const deadline = new Date(Date.now() - timeoutHours * 60 * 60 * 1000)
    if (content.updatedAt > deadline) continue

    const dedupeKey = `REMIND:${content.id}:${dateKey()}`
    try {
      await prisma.task.create({
        data: {
          type: 'REMIND',
          payload: JSON.stringify({ contentId: content.id }),
          status: 'DONE',
          dedupeKey
        }
      })
    } catch {
      continue
    }

    const evaluation = await evaluateCurrentStep(prisma, content.id, workflow)
    if (!evaluation.step) continue
    const auditors = await findUserIdsByRoleCodes(prisma, evaluation.step.roleCodes)
    await notifyMany(prisma, auditors, {
      title: '审核超时提醒',
      body: `《${content.title}》已超过 ${timeoutHours} 小时未审核`,
      type: 'AUDIT',
      link: '/audit'
    })
    sent += 1
  }
  return sent
}
