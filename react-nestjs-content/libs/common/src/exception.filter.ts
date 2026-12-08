import type { ArgumentsHost, ExceptionFilter } from '@nestjs/common';
import { Catch, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ZodError } from 'zod';
import { BusinessException, ERROR_CODES } from './errors';
import { currentTraceId } from './trace';

/** 统一异常响应体 */
interface ErrorBody {
  code: number;
  messageKey: string;
  data: { args?: Record<string, unknown> } | null;
  traceId: string;
}

/**
 * 全局异常过滤器：把异常转换为统一错误包络，绝不泄露堆栈。
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  /**
   * @param exception 捕获到的异常
   * @param host 参数宿主
   */
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const body = this.toErrorBody(exception);
    if (body.code === ERROR_CODES.INTERNAL || response.statusCode >= 500) {
      const detail = exception instanceof Error ? exception.message : String(exception);
      const stack = exception instanceof Error ? exception.stack : undefined;
      this.logger.error(`${request.method} ${request.url} 未处理异常：${detail}`, stack);
    }

    const status = this.toStatus(exception, body);
    response.status(status).json(body);
  }

  /**
   * 把任意异常映射为错误包络。
   * @param exception 异常对象
   * @returns 错误包络
   */
  private toErrorBody(exception: unknown): ErrorBody {
    const traceId = currentTraceId();

    if (exception instanceof BusinessException) {
      return {
        code: exception.code,
        messageKey: this.messageKeyOf(exception),
        data: exception.args ? { args: exception.args } : null,
        traceId,
      };
    }

    if (exception instanceof ZodError) {
      return {
        code: ERROR_CODES.VALIDATION_FAILED,
        messageKey: 'error.common.validationFailed',
        data: { args: { issues: exception.issues } },
        traceId,
      };
    }

    if (exception instanceof HttpException) {
      const payload = exception.getResponse();
      if (payload && typeof payload === 'object') {
        const record = payload as { code?: number; messageKey?: string; args?: Record<string, unknown> };
        if (typeof record.code === 'number' && record.code >= 10000) {
          return {
            code: record.code,
            messageKey: record.messageKey ?? 'error.common.internal',
            data: record.args ? { args: record.args } : null,
            traceId,
          };
        }
      }
      return {
        code: this.codeOfStatus(exception.getStatus()),
        messageKey: this.messageKeyOfStatus(exception.getStatus()),
        data: null,
        traceId,
      };
    }

    // Prisma 唯一约束冲突（P2002）等已知数据库错误
    const prismaCode = (exception as { code?: string })?.code;
    if (typeof prismaCode === 'string' && prismaCode.startsWith('P2')) {
      return {
        code: prismaCode === 'P2002' ? ERROR_CODES.CONFLICT : ERROR_CODES.BAD_REQUEST,
        messageKey: prismaCode === 'P2002' ? 'error.common.conflict' : 'error.common.badRequest',
        data: null,
        traceId,
      };
    }

    return { code: ERROR_CODES.INTERNAL, messageKey: 'error.common.internal', data: null, traceId };
  }

  /**
   * 推导 HTTP 状态码。
   * @param exception 异常
   * @param body 错误包络
   */
  private toStatus(exception: unknown, body: ErrorBody): number {
    if (exception instanceof HttpException) return exception.getStatus();
    switch (body.code) {
      case ERROR_CODES.UNAUTHORIZED:
        return HttpStatus.UNAUTHORIZED;
      case ERROR_CODES.FORBIDDEN:
        return HttpStatus.FORBIDDEN;
      case ERROR_CODES.NOT_FOUND:
        return HttpStatus.NOT_FOUND;
      case ERROR_CODES.CONFLICT:
        return HttpStatus.CONFLICT;
      case ERROR_CODES.VALIDATION_FAILED:
        return HttpStatus.BAD_REQUEST;
      default:
        return HttpStatus.INTERNAL_SERVER_ERROR;
    }
  }

  /**
   * 读取 BusinessException 的 messageKey（payload 内）。
   * @param exception 业务异常
   */
  private messageKeyOf(exception: BusinessException): string {
    const payload = exception.getResponse() as { messageKey?: string };
    return payload.messageKey ?? 'error.common.internal';
  }

  /**
   * 由状态码映射通用错误码。
   * @param status HTTP 状态码
   */
  private codeOfStatus(status: number): number {
    switch (status) {
      case HttpStatus.UNAUTHORIZED:
        return ERROR_CODES.UNAUTHORIZED;
      case HttpStatus.FORBIDDEN:
        return ERROR_CODES.FORBIDDEN;
      case HttpStatus.NOT_FOUND:
        return ERROR_CODES.NOT_FOUND;
      case HttpStatus.CONFLICT:
        return ERROR_CODES.CONFLICT;
      case HttpStatus.BAD_REQUEST:
        return ERROR_CODES.VALIDATION_FAILED;
      default:
        return status >= 500 ? ERROR_CODES.INTERNAL : ERROR_CODES.BAD_REQUEST;
    }
  }

  /**
   * 由状态码映射 i18n 文案 key。
   * @param status HTTP 状态码
   */
  private messageKeyOfStatus(status: number): string {
    switch (status) {
      case HttpStatus.UNAUTHORIZED:
        return 'error.common.unauthorized';
      case HttpStatus.FORBIDDEN:
        return 'error.common.forbidden';
      case HttpStatus.NOT_FOUND:
        return 'error.common.notFound';
      case HttpStatus.CONFLICT:
        return 'error.common.conflict';
      case HttpStatus.BAD_REQUEST:
        return 'error.common.badRequest';
      default:
        return 'error.common.internal';
    }
  }
}
