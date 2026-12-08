import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '../../../../packages/prisma/generated/content';
import { applySqlitePragmas, resolveDatabaseUrl, WriteQueue } from '../../../common/src';

/**
 * content 模块独立 PrismaClient（含 FTS5 虚拟表访问）。
 */
@Injectable()
export class ContentPrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly writeQueue = new WriteQueue();

  constructor() {
    super({ datasourceUrl: resolveDatabaseUrl('CONTENT_DB_URL'), log: ['warn', 'error'] });
  }

  /** 连接并设置 PRAGMA */
  async onModuleInit(): Promise<void> {
    await this.$connect();
    await applySqlitePragmas(this, 'content');
  }

  /** 断开连接 */
  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }

  /**
   * 串行执行写操作。
   * @param task 写任务
   */
  async write<T>(task: () => Promise<T>): Promise<T> {
    return this.writeQueue.run(task);
  }

  /** 健康检查 */
  async ping(): Promise<boolean> {
    try {
      await this.$queryRawUnsafe('SELECT 1');
      return true;
    } catch {
      return false;
    }
  }
}
