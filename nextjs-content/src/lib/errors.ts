import { ZodError } from 'zod'
import { logger } from './logger'

/** 业务错误基类：携带错误码与 HTTP 状态，不向客户端泄露堆栈 */
export class AppError extends Error {
  readonly code: string
  readonly status: number

  constructor(message: string, code = 'INTERNAL_ERROR', status = 500) {
    super(message)
    this.name = 'AppError'
    this.code = code
    this.status = status
  }
}

/** 无权限 */
export class ForbiddenError extends AppError {
  constructor(permission?: string) {
    super(permission ? `无权限执行该操作（${permission}）` : '无权限执行该操作', 'FORBIDDEN', 403)
  }
}

/** 未登录 */
export class UnauthorizedError extends AppError {
  constructor(message = '请先登录') {
    super(message, 'UNAUTHORIZED', 401)
  }
}

/** 参数校验失败 */
export class ValidationError extends AppError {
  constructor(message = '参数校验失败') {
    super(message, 'VALIDATION_ERROR', 400)
  }
}

/** 状态机不允许的流转 */
export class StateError extends AppError {
  constructor(message: string) {
    super(message, 'STATE_ERROR', 409)
  }
}

/** 资源不存在 */
export class NotFoundError extends AppError {
  constructor(message = '资源不存在') {
    super(message, 'NOT_FOUND', 404)
  }
}

/** 资源冲突（唯一键、被引用等） */
export class ConflictError extends AppError {
  constructor(message: string) {
    super(message, 'CONFLICT', 409)
  }
}

/** Server Action 统一返回结构 */
export type ActionResult<T = unknown> = { ok: true; data: T } | { ok: false; error: string; code?: string }

/** 构造成功返回 */
export function ok<T>(data: T): ActionResult<T> {
  return { ok: true, data }
}

/**
 * 将异常转成前端可读的统一返回，完整错误写服务端日志
 */
export function fail(error: unknown): ActionResult<never> {
  if (error instanceof AppError) {
    logger.warn({ code: error.code }, error.message)
    return { ok: false, error: error.message, code: error.code }
  }
  if (error instanceof ZodError) {
    const first = error.issues[0]
    const message = first ? `${first.path.join('.') || '参数'}：${first.message}` : '参数校验失败'
    logger.warn({ issues: error.issues }, 'zod validation failed')
    return { ok: false, error: message, code: 'VALIDATION_ERROR' }
  }
  const message = error instanceof Error ? error.message : String(error)
  if (message.includes('Unique constraint')) {
    return { ok: false, error: '数据已存在，请勿重复提交', code: 'CONFLICT' }
  }
  logger.error({ err: error }, 'unhandled action error')
  return { ok: false, error: '服务暂时不可用，请稍后重试', code: 'INTERNAL_ERROR' }
}
