import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { LOG_KEY } from '../../common/decorators';
import { AuthUser } from '../../common/types';
import { OperationLogService } from './operation-log.service';

/** @Log 装饰器元数据 */
interface LogMeta {
  action: string;
  target?: string;
}

/**
 * 操作日志拦截器：在写操作成功后落库。
 */
@Injectable()
export class LogInterceptor implements NestInterceptor {
  private readonly logger = new Logger(LogInterceptor.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly logService: OperationLogService,
  ) {}

  /** 成功返回后异步写入日志 */
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const meta = this.reflector.getAllAndOverride<LogMeta>(LOG_KEY, [context.getHandler(), context.getClass()]);
    if (!meta) return next.handle();

    const request = context.switchToHttp().getRequest();
    const user = request.user as AuthUser | undefined;
    const ip = (request.headers['x-forwarded-for'] as string)?.split(',')[0] ?? request.ip;
    const params = request.params as Record<string, string>;

    return next.handle().pipe(
      tap((result) => {
        const target = meta.target ? `${meta.target}:${params?.id ?? ''}` : params?.id ?? null;
        void this.logService.write({
          userId: user?.id,
          username: user?.username,
          ip,
          action: meta.action,
          target,
          after: result ? JSON.stringify(result).slice(0, 2000) : null,
        });
      }),
    );
  }
}
