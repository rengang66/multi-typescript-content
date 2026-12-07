/**
 * 全局状态常量：SQLite 无原生枚举，所有枚举值以此文件为唯一来源。
 */

/** 内容状态 */
export const CONTENT_STATUS = {
  DRAFT: 'DRAFT',
  PENDING: 'PENDING',
  AUDITING: 'AUDITING',
  REJECTED: 'REJECTED',
  APPROVED: 'APPROVED',
  PUBLISHED: 'PUBLISHED',
  OFFLINE: 'OFFLINE',
  ARCHIVED: 'ARCHIVED',
} as const;
export type ContentStatus = (typeof CONTENT_STATUS)[keyof typeof CONTENT_STATUS];

/** 内容状态中文标签（导出与前端展示共用） */
export const CONTENT_STATUS_LABELS: Record<string, string> = {
  DRAFT: '草稿',
  PENDING: '待提交',
  AUDITING: '审核中',
  REJECTED: '已驳回',
  APPROVED: '已通过',
  PUBLISHED: '已发布',
  OFFLINE: '已下线',
  ARCHIVED: '已归档',
};

/** 审核任务状态 */
export const AUDIT_TASK_STATUS = {
  PENDING: 'PENDING',
  DONE: 'DONE',
  CANCELLED: 'CANCELLED',
} as const;
export type AuditTaskStatus = (typeof AUDIT_TASK_STATUS)[keyof typeof AUDIT_TASK_STATUS];

/** 审核结果 */
export const AUDIT_RESULT = {
  PASS: 'PASS',
  REJECT: 'REJECT',
} as const;
export type AuditResult = (typeof AUDIT_RESULT)[keyof typeof AUDIT_RESULT];

/** 审核节点模式：SIGN 会签 / OR 或签 */
export const AUDIT_MODE = {
  SIGN: 'SIGN',
  OR: 'OR',
} as const;

/** 审核流程适用范围 */
export const AUDIT_SCOPE = {
  CATEGORY: 'CATEGORY',
  MODEL: 'MODEL',
  DEFAULT: 'DEFAULT',
} as const;

/** 发布记录状态 */
export const PUBLISH_STATUS = {
  PENDING: 'PENDING',
  SUCCESS: 'SUCCESS',
  FAILED: 'FAILED',
} as const;

/** 发布动作 */
export const PUBLISH_ACTION = {
  PUBLISH: 'PUBLISH',
  OFFLINE: 'OFFLINE',
} as const;

/** 发布模式 */
export const PUBLISH_MODE = {
  MANUAL: 'MANUAL',
  SCHEDULED: 'SCHEDULED',
  AUTO: 'AUTO',
} as const;

/** 发布渠道编码 */
export const CHANNEL_CODE = {
  WEB: 'WEB',
  APP: 'APP',
  MINI: 'MINI',
  H5: 'H5',
  THIRD: 'THIRD',
} as const;
export type ChannelCode = (typeof CHANNEL_CODE)[keyof typeof CHANNEL_CODE];
export const CHANNEL_LABELS: Record<string, string> = {
  WEB: 'Web 站点',
  APP: 'App',
  MINI: '小程序',
  H5: 'H5',
  THIRD: '第三方',
};

/** 用户状态 */
export const USER_STATUS = {
  ACTIVE: 'ACTIVE',
  DISABLED: 'DISABLED',
  LOCKED: 'LOCKED',
} as const;

/** 数据权限范围 */
export const DATA_SCOPE = {
  ALL: 'ALL',
  SITE: 'SITE',
  CATEGORY: 'CATEGORY',
  SELF: 'SELF',
} as const;
export type DataScope = (typeof DATA_SCOPE)[keyof typeof DATA_SCOPE];

/** 评论状态 */
export const COMMENT_STATUS = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  BLOCKED: 'BLOCKED',
} as const;

/** 评论审批模式：PRE 先审后发 / POST 先发后审 */
export const COMMENT_AUDIT_MODE = {
  PRE: 'PRE',
  POST: 'POST',
} as const;

/** 媒体类型 */
export const MEDIA_TYPE = {
  IMAGE: 'IMAGE',
  VIDEO: 'VIDEO',
  AUDIO: 'AUDIO',
  DOC: 'DOC',
} as const;

/** 权限类型 */
export const PERMISSION_TYPE = {
  MENU: 'MENU',
  BUTTON: 'BUTTON',
  API: 'API',
} as const;

/** 敏感词级别 */
export const SENSITIVE_LEVEL = {
  NORMAL: 'NORMAL',
  HIGH: 'HIGH',
} as const;

/** 正文格式 */
export const BODY_FORMAT = {
  HTML: 'HTML',
  MARKDOWN: 'MARKDOWN',
} as const;

/** 通知渠道 */
export const NOTIFY_CHANNEL = {
  INBOX: 'INBOX',
  EMAIL: 'EMAIL',
  SMS: 'SMS',
} as const;

/** 栏目排序规则 */
export const SORT_RULE = {
  WEIGHT_DESC: 'WEIGHT_DESC',
  PUBLISHED_AT_DESC: 'PUBLISHED_AT_DESC',
} as const;

/** 推荐位填充方式 */
export const FILL_MODE = {
  MANUAL: 'MANUAL',
  RULE: 'RULE',
} as const;

/** 通用状态：启用/停用 */
export const COMMON_STATUS = {
  ACTIVE: 'ACTIVE',
  DISABLED: 'DISABLED',
} as const;
