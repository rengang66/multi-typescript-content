import { Injectable } from '@nestjs/common';
import type { OutboxMessage, ScheduledJobContext } from './types';

/** Outbox 事件处理器 */
export type OutboxHandler = (message: OutboxMessage) => Promise<void>;

/** 定时任务处理器 */
export type JobHandler = (payload: Record<string, unknown>, job: ScheduledJobContext) => Promise<void>;

/**
 * Outbox 事件处理器注册表：跨模块事件只通过此处解析消费端。
 */
@Injectable()
export class OutboxHandlerRegistry {
  private readonly handlers = new Map<string, OutboxHandler[]>();

  /**
   * 注册事件处理器。
   * @param eventType 事件类型，例如 content.approved
   * @param handler 处理器
   */
  register(eventType: string, handler: OutboxHandler): void {
    const list = this.handlers.get(eventType) ?? [];
    list.push(handler);
    this.handlers.set(eventType, list);
  }

  /**
   * 获取事件的全部处理器。
   * @param eventType 事件类型
   */
  get(eventType: string): OutboxHandler[] {
    return this.handlers.get(eventType) ?? [];
  }
}

/**
 * 定时任务处理器注册表（PUBLISH / RETRY_PUBLISH / OFFLINE / AUDIT_TIMEOUT / CLEANUP / REPORT / BACKUP）。
 */
@Injectable()
export class JobHandlerRegistry {
  private readonly handlers = new Map<string, JobHandler>();

  /**
   * 注册任务处理器。
   * @param type 任务类型
   * @param handler 处理器
   */
  register(type: string, handler: JobHandler): void {
    this.handlers.set(type, handler);
  }

  /**
   * 解析任务处理器。
   * @param type 任务类型
   */
  get(type: string): JobHandler | undefined {
    return this.handlers.get(type);
  }
}
