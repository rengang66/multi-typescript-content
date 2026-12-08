import { BusinessException } from '../../common/src';

/** 内容状态（与 Prisma 存储值一致） */
export const CONTENT_STATUS = {
  DRAFT: 'DRAFT',
  PENDING: 'PENDING_AUDIT',
  AUDITING: 'AUDITING',
  REJECTED: 'REJECTED',
  APPROVED: 'APPROVED',
  PUBLISHED: 'PUBLISHED',
  OFFLINE: 'OFFLINE',
  ARCHIVED: 'ARCHIVED',
} as const;

export type ContentStatus = (typeof CONTENT_STATUS)[keyof typeof CONTENT_STATUS];

/** 合法状态迁移表（唯一出口） */
export const CONTENT_TRANSITIONS: Record<ContentStatus, ContentStatus[]> = {
  DRAFT: ['PENDING_AUDIT'],
  PENDING_AUDIT: ['AUDITING', 'REJECTED', 'DRAFT'],
  AUDITING: ['APPROVED', 'REJECTED'],
  REJECTED: ['DRAFT', 'PENDING_AUDIT'],
  APPROVED: ['PUBLISHED', 'OFFLINE'],
  PUBLISHED: ['OFFLINE'],
  OFFLINE: ['PUBLISHED', 'ARCHIVED'],
  ARCHIVED: [],
};

/** 内容类型 */
export const CONTENT_TYPES = ['ARTICLE', 'GALLERY', 'VIDEO', 'TOPIC', 'NOTICE', 'LINK'] as const;

/** 动态字段类型 */
export const FIELD_TYPES = [
  'TEXT',
  'RICH_TEXT',
  'IMAGE',
  'VIDEO',
  'ATTACHMENT',
  'DATE',
  'SELECT',
  'RELATION',
] as const;

/** 正文格式 */
export const BODY_FORMATS = ['HTML', 'MARKDOWN'] as const;

/** content 模块错误码（2xxxx 段） */
export const CONTENT_ERRORS = {
  INVALID_TRANSITION: 20001,
  SENSITIVE_BLOCKED: 20002,
  MODEL_FIELD_INVALID: 20003,
  VERSION_NOT_FOUND: 20004,
  CONTENT_DELETED: 20005,
  AUDIT_TASK_INVALID: 20006,
  AUDIT_FLOW_MISSING: 20007,
} as const;

/**
 * 断言状态迁移合法，非法时抛 400 INVALID_TRANSITION。
 * @param from 当前状态
 * @param to 目标状态
 */
export function assertTransit(from: string, to: ContentStatus): void {
  const allowed = CONTENT_TRANSITIONS[from as ContentStatus] ?? [];
  if (!allowed.includes(to)) {
    throw new BusinessException(CONTENT_ERRORS.INVALID_TRANSITION, 'error.content.invalidTransition', 400, {
      from,
      to,
      allowed,
    });
  }
}
