import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * 全局错误码（按设计文档 §10.2 分段）。
 * 1xxxx auth、2xxxx content、3xxxx publish、4xxxx media、5xxxx interaction、6xxxx analytics、7xxxx config、9xxxx common
 */
export const ERROR_CODES = {
  SUCCESS: 0,
  INTERNAL: 90000,
  VALIDATION_FAILED: 90001,
  NOT_FOUND: 90002,
  FORBIDDEN: 90003,
  UNAUTHORIZED: 90004,
  CONFLICT: 90005,
  RATE_LIMITED: 90006,
  BAD_REQUEST: 90007,
} as const;

/** 业务异常：携带错误码、i18n messageKey 与可选参数，由全局过滤器统一序列化 */
export class BusinessException extends HttpException {
  /**
   * @param code 错误码（集中常量）
   * @param messageKey i18n 文案 key
   * @param status HTTP 状态码
   * @param args 文案插值参数
   */
  constructor(
    public readonly code: number,
    messageKey: string,
    status: HttpStatus | number = HttpStatus.BAD_REQUEST,
    public readonly args?: Record<string, unknown>,
  ) {
    super({ code, messageKey, args }, status);
  }
}

/** 常用业务异常的快捷构造 */
export const bizError = {
  /** 400 参数校验失败 */
  validation: (args?: Record<string, unknown>) =>
    new BusinessException(ERROR_CODES.VALIDATION_FAILED, 'error.common.validationFailed', HttpStatus.BAD_REQUEST, args),
  /** 400 错误请求 */
  badRequest: (messageKey = 'error.common.badRequest', args?: Record<string, unknown>) =>
    new BusinessException(ERROR_CODES.BAD_REQUEST, messageKey, HttpStatus.BAD_REQUEST, args),
  /** 401 未认证 */
  unauthorized: (messageKey = 'error.common.unauthorized') =>
    new BusinessException(ERROR_CODES.UNAUTHORIZED, messageKey, HttpStatus.UNAUTHORIZED),
  /** 403 无权限 */
  forbidden: (messageKey = 'error.common.forbidden') =>
    new BusinessException(ERROR_CODES.FORBIDDEN, messageKey, HttpStatus.FORBIDDEN),
  /** 404 不存在 */
  notFound: (messageKey = 'error.common.notFound', args?: Record<string, unknown>) =>
    new BusinessException(ERROR_CODES.NOT_FOUND, messageKey, HttpStatus.NOT_FOUND, args),
  /** 409 冲突 */
  conflict: (messageKey = 'error.common.conflict', args?: Record<string, unknown>) =>
    new BusinessException(ERROR_CODES.CONFLICT, messageKey, HttpStatus.CONFLICT, args),
  /** 500 内部错误 */
  internal: (messageKey = 'error.common.internal') =>
    new BusinessException(ERROR_CODES.INTERNAL, messageKey, HttpStatus.INTERNAL_SERVER_ERROR),
};
