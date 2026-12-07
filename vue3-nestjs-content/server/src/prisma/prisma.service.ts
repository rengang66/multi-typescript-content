import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

/**
 * Prisma 客户端封装：启动时开启 WAL 与 busy_timeout，适配 SQLite 单写者模型。
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    super({ log: ['warn', 'error'] });
  }

  /** 连接数据库并设置 SQLite PRAGMA */
  async onModuleInit(): Promise<void> {
    await this.$connect();
    try {
      await this.$queryRawUnsafe('PRAGMA journal_mode=WAL;');
      await this.$queryRawUnsafe('PRAGMA busy_timeout=5000;');
      await this.$queryRawUnsafe('PRAGMA foreign_keys=ON;');
    } catch (error) {
      this.logger.warn(`SQLite PRAGMA 设置失败：${(error as Error).message}`);
    }
  }

  /** 断开连接 */
  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }

  /**
   * 健康检查：执行 SELECT 1。
   */
  async ping(): Promise<boolean> {
    try {
      await this.$queryRawUnsafe('SELECT 1');
      return true;
    } catch {
      return false;
    }
  }
}
