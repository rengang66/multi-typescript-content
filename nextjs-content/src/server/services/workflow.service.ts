import type { Workflow } from '@prisma/client'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'
import { NotFoundError } from '@/lib/errors'
import { parseJson } from '@/lib/json'
import { z } from 'zod'
import { workflowStepSchema } from '@/lib/validators/misc'
import { getRoleCodesOfUser } from './user.service'
import type { DbClient } from './types'

const stepsSchema = z.array(workflowStepSchema)
export type WorkflowStep = z.infer<typeof workflowStepSchema>

/** 解析工作流步骤 JSON */
export function parseWorkflowSteps(wf: Workflow | null | undefined): WorkflowStep[] {
  if (!wf) return []
  return parseJson(wf.steps, stepsSchema, [])
}

/**
 * 解析内容适用的工作流：优先栏目绑定，其次默认流程
 */
export async function resolveWorkflow(db: DbClient, categoryId: string): Promise<Workflow | null> {
  const specific = await db.workflow.findFirst({
    where: { categoryId, enabled: true, deletedAt: null }
  })
  if (specific) return specific
  return db.workflow.findFirst({ where: { categoryId: null, enabled: true, deletedAt: null } })
}

export interface StepEvaluation {
  /** 当前待处理步骤，null 表示全部通过 */
  step: WorkflowStep | null
  isLast: boolean
  passed: boolean
}

/**
 * 判断内容当前所处审核步骤
 * ANY：任一人通过即推进；ALL：角色成员全部通过才推进
 */
export async function evaluateCurrentStep(
  db: DbClient,
  contentId: string,
  wf: Workflow | null
): Promise<StepEvaluation> {
  const steps = parseWorkflowSteps(wf)
  if (steps.length === 0) return { step: null, isLast: true, passed: true }

  const records = await db.auditRecord.findMany({ where: { contentId } })
  for (let index = 0; index < steps.length; index += 1) {
    const step = steps[index]
    const passedRecords = records.filter((r) => r.step === step.step && r.result === 'PASS')
    let passed = false
    if (step.mode === 'ALL') {
      const members = await db.userRole.findMany({
        where: { role: { code: { in: step.roleCodes } }, user: { status: 'ACTIVE', deletedAt: null } },
        select: { userId: true }
      })
      const memberIds = [...new Set(members.map((m) => m.userId))]
      passed = memberIds.length > 0 && memberIds.every((uid) => passedRecords.some((r) => r.auditorId === uid))
    } else {
      passed = passedRecords.length > 0
    }
    if (!passed) {
      return { step, isLast: index === steps.length - 1, passed: false }
    }
  }
  return { step: null, isLast: true, passed: true }
}

/** 判断用户所属角色是否可执行指定步骤 */
export async function canUserAuditStep(userId: string, step: WorkflowStep): Promise<boolean> {
  const roleCodes = await getRoleCodesOfUser(userId)
  return roleCodes.some((code) => step.roleCodes.includes(code))
}

/** 查询工作流列表 */
export async function listWorkflows(): Promise<Workflow[]> {
  return prisma.workflow.findMany({ where: { deletedAt: null }, orderBy: { name: 'asc' } })
}

/** 按 ID 获取工作流 */
export async function getWorkflowById(id: string): Promise<Workflow> {
  const wf = await prisma.workflow.findFirst({ where: { id, deletedAt: null } })
  if (!wf) throw new NotFoundError('工作流不存在')
  return wf
}

/** Prisma 原生查询类型占位，保持导出稳定 */
export type WorkflowWhere = Prisma.WorkflowWhereInput
