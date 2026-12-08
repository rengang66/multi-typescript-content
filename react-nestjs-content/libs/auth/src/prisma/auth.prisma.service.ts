import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '../../../../packages/prisma/generated/auth';
import { applySqlitePragmas, resolveDatabaseUrl, WriteQueue } from '../../../common/src';

/**
 * auth 模块独立 PrismaClient：仅在此文件实例化，写操作经串行队列。
 */
@Injectable()
export class AuthPrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly writeQueue = new WriteQueue();

  constructor() {
    super({ datasourceUrl: resolveDatabaseUrl('AUTH_DB_URL'), log: ['warn', 'error'] });
  }

  /** 连接并设置 SQLite PRAGMA */
  async onModuleInit(): Promise<void> {
    await this.$connect();
    await applySqlitePragmas(this, 'auth');
  }

  /** 断开连接 */
  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }

  /**
   * 串行执行写操作，避免 SQLITE_BUSY。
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
