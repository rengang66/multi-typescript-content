import type { CallHandler, ExecutionContext, NestInterceptor } from '@nestjs/common';
import { Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { OPERATION_KEY, currentTraceId, type AuthUser } from '../../common/src';
import { OperationLogService } from './operation-log.service';

/** 带日志上下文的请求 */
type LoggedRequest = Request & { user?: AuthUser; logBefore?: unknown; logTargetId?: string };

/**
 * 操作日志拦截器：拦截写方法，响应后异步落库（失败不影响主请求）。
 */
@Injectable()
export class OperationLogInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly logs: OperationLogService,
  ) {}

  /**
   * @param context 执行上下文
   * @param next 调用链
   */
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<LoggedRequest>();
    const meta = this.reflector.get<{ action: string; targetType: string }>(OPERATION_KEY, context.getHandler());
    const writeMethod = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method);
    if (!meta || !writeMethod) return next.handle();

    return next.handle().pipe(
      tap((data) => {
        const targetId = request.logTargetId ?? this.extractTargetId(data, request);
        void this.logs.record({
          userId: request.user?.id ?? 'anonymous',
          ip: request.ip ?? '',
          action: meta.action,
          targetType: meta.targetType,
          targetId,
          before: request.logBefore,
          after: data,
          traceId: currentTraceId(),
        });
      }),
    );
  }

  /**
   * 尽力从响应体或路径参数推导目标 id。
   * @param data 响应数据
   * @param request 请求
   */
  private extractTargetId(data: unknown, request: LoggedRequest): string | undefined {
    if (data && typeof data === 'object') {
      const record = data as Record<string, unknown>;
      if (typeof record.id === 'string') return record.id;
    }
    const params = request.params as Record<string, string> | undefined;
    return params?.id;
  }
}
