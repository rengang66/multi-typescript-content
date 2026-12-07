import { z } from 'zod'
import { AUDIT_MODES, CHANNELS, COMMENT_STATUSES } from './enums'

/** 媒体信息更新 */
export const mediaUpdateSchema = z.object({
  id: z.string().min(1),
  folder: z.string().max(100).optional(),
  tags: z.array(z.string().max(30)).max(20).optional()
})

/** 媒体删除 */
export const mediaDeleteSchema = z.object({ id: z.string().min(1) })

/** 推荐位 */
export const recommendSlotSchema = z.object({
  id: z.string().optional(),
  code: z
    .string()
    .min(1, '编码不能为空')
    .max(50)
    .regex(/^[a-z0-9-]+$/, '编码仅支持小写字母、数字与短横线'),
  name: z.string().min(1, '名称不能为空').max(50),
  siteId: z.string().min(1)
})

/** 推荐位条目 */
export const recommendItemsSchema = z.object({
  slotId: z.string().min(1),
  contentIds: z.array(z.string().min(1)).min(1),
  startAt: z.preprocess((v) => (v === '' ? undefined : v), z.coerce.date().optional()),
  endAt: z.preprocess((v) => (v === '' ? undefined : v), z.coerce.date().optional())
})

export const recommendSortSchema = z.object({
  slotId: z.string().min(1),
  itemIds: z.array(z.string().min(1))
})

export const recommendRemoveSchema = z.object({ itemId: z.string().min(1) })

/** 审核动作 */
export const auditActionSchema = z.object({
  contentId: z.string().min(1),
  comment: z.string().max(500).optional()
})

/** 发布/下线 */
export const publishActionSchema = z.object({
  contentId: z.string().min(1),
  channels: z.array(z.enum(CHANNELS)).min(1).optional(),
  publishAt: z.preprocess((v) => (v === '' ? undefined : v), z.coerce.date().optional())
})

export const offlineActionSchema = z.object({ contentId: z.string().min(1) })

/** 前台评论提交 */
export const commentSubmitSchema = z.object({
  contentId: z.string().min(1),
  nickname: z.string().min(1, '请填写昵称').max(30),
  email: z.string().email('邮箱格式不正确').optional().or(z.literal('')),
  body: z.string().min(1, '评论内容不能为空').max(1000),
  parentId: z.string().optional()
})

/** 后台评论操作 */
export const commentModerateSchema = z.object({
  id: z.string().min(1),
  status: z.enum(COMMENT_STATUSES)
})

export const commentReplySchema = z.object({
  contentId: z.string().min(1),
  parentId: z.string().min(1),
  body: z.string().min(1).max(1000)
})

/** 系统配置 kv */
export const configSaveSchema = z.object({
  values: z.record(z.unknown())
})

/** 敏感词导入 */
export const sensitiveImportSchema = z.object({
  words: z.string().min(1, '请粘贴敏感词'),
  category: z.string().max(30).optional()
})

export const sensitiveDeleteSchema = z.object({ id: z.string().min(1) })

/** 工作流配置 */
export const workflowStepSchema = z.object({
  step: z.coerce.number().int().min(1),
  roleCodes: z.array(z.string()).min(1, '至少选择一个角色'),
  mode: z.enum(AUDIT_MODES).default('ANY')
})

export const workflowSaveSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1).max(50),
  categoryId: z.string().optional(),
  steps: z.array(workflowStepSchema).min(1, '至少配置一个审核步骤'),
  timeoutHours: z.coerce.number().int().min(1).max(720).optional(),
  enabled: z.boolean().default(true)
})

/** 操作日志查询 */
export const logQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  action: z.string().optional(),
  targetType: z.string().optional(),
  username: z.string().optional()
})

/** 开放 API 指标上报 */
export const metricReportSchema = z.object({
  contentId: z.string().min(1),
  pv: z.coerce.number().int().min(0).default(0),
  uv: z.coerce.number().int().min(0).default(0),
  likes: z.coerce.number().int().min(0).default(0),
  shares: z.coerce.number().int().min(0).default(0)
})

/** 通知已读 */
export const notifyReadSchema = z.object({ id: z.string().min(1) })
