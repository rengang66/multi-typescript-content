import type { CallHandler, ExecutionContext, LoggerService, NestInterceptor } from '@nestjs/common';
import { Injectable, StreamableFile } from '@nestjs/common';
import pino from 'pino';
import type { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { currentTraceId } from './trace';

/**
 * Pino 日志实现：每条日志自动携带 traceId。
 */
export class PinoLoggerService implements LoggerService {
  private readonly logger = pino({
    level: process.env.LOG_LEVEL || 'info',
    base: undefined,
    mixin: () => ({ traceId: currentTraceId() }),
  });

  private write(level: 'info' | 'error' | 'warn' | 'debug' | 'trace', message: unknown, context?: string): void {
    const payload: Record<string, unknown> = { context };
    if (message instanceof Error) {
      payload.err = { message: message.message, stack: message.stack };
    } else {
      payload.msg = message;
    }
    this.logger[level](payload);
  }

  log(message: unknown, context?: string): void {
    this.write('info', message, context);
  }

  error(message: unknown, stack?: string, context?: string): void {
    this.logger.error({ context, msg: message, stack });
  }

  warn(message: unknown, context?: string): void {
    this.write('warn', message, context);
  }

  debug(message: unknown, context?: string): void {
    this.write('debug', message, context);
  }

  verbose(message: unknown, context?: string): void {
    this.write('trace', message, context);
  }
}

/** 全局日志实例（供非 DI 场景使用） */
export const appLogger = new PinoLoggerService();

/**
 * 统一响应拦截器：把返回值包装为 { code, messageKey, data, traceId }。
 * 流式下载（StreamableFile）与已发送响应直接放行。
 */
@Injectable()
export class TransformInterceptor<T> implements NestInterceptor<T, unknown> {
  /**
   * @param _context 执行上下文
   * @param next 调用链
   */
  intercept(_context: ExecutionContext, next: CallHandler<T>): Observable<unknown> {
    return next.handle().pipe(
      map((data): unknown => {
        if (data instanceof StreamableFile) return data;
        return {
          code: 0,
          messageKey: 'common.success',
          data: data === undefined ? null : data,
          traceId: currentTraceId(),
        };
      }),
    );
  }
}
