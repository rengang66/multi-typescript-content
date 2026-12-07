import { CallHandler, ExecutionContext, Injectable, NestInterceptor, StreamableFile } from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

/** 统一响应体 */
export interface ApiResponse<T> {
  code: number;
  message: string;
  data: T;
}

/**
 * 统一响应拦截器：把业务返回值包装为 { code, message, data }。
 */
@Injectable()
export class TransformInterceptor<T> implements NestInterceptor<T, unknown> {
  /** 包装响应；流式下载与已发送响应直接放行 */
  intercept(context: ExecutionContext, next: CallHandler<T>): Observable<unknown> {
    return next.handle().pipe(
      map((data): unknown => {
        if (data instanceof StreamableFile) return data;
        const response = context.switchToHttp().getResponse();
        if (response?.headersSent) return data;
        return {
          code: 0,
          message: 'success',
          data: data === undefined ? null : data,
        };
      }),
    );
  }
}
