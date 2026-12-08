import { randomUUID } from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';
import type { NextFunction, Request, Response } from 'express';

/** 每个请求的追踪上下文 */
interface TraceContext {
  traceId: string;
}

const storage = new AsyncLocalStorage<TraceContext>();

/**
 * 获取当前请求 traceId（无上下文时返回 '-'）。
 * @returns traceId
 */
export function currentTraceId(): string {
  return storage.getStore()?.traceId ?? '-';
}

/**
 * Express 中间件：接受上游 X-Request-Id，否则生成 uuid，并回写响应头。
 * @param req 请求
 * @param res 响应
 * @param next 下一个中间件
 */
export function traceMiddleware(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers['x-request-id'];
  const traceId = (Array.isArray(header) ? header[0] : header) || randomUUID();
  res.setHeader('X-Request-Id', traceId);
  storage.run({ traceId }, () => next());
}
