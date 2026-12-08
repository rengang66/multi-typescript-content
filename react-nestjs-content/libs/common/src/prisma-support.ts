import PQueue from 'p-queue';

/** 可执行 PRAGMA 的最小 PrismaClient 形状 */
interface RawCapableClient {
  $queryRawUnsafe: (query: string, ...values: unknown[]) => Promise<unknown>;
}

/**
 * SQLite 连接初始化：WAL + busy_timeout + synchronous=NORMAL + foreign_keys。
 * @param client 任一模块的 PrismaClient
 * @param label 模块名（用于告警）
 */
export async function applySqlitePragmas(client: RawCapableClient, label: string): Promise<void> {
  const pragmas = [
    'PRAGMA journal_mode=WAL;',
    'PRAGMA busy_timeout=5000;',
    'PRAGMA synchronous=NORMAL;',
    'PRAGMA foreign_keys=ON;',
  ];
  for (const pragma of pragmas) {
    try {
      await client.$queryRawUnsafe(pragma);
    } catch (error) {
      // PRAGMA 失败不阻断启动，但必须留下可观测告警
      console.warn(`[prisma:${label}] ${pragma} 执行失败：${(error as Error).message}`);
    }
  }
}

/**
 * 每模块单写者队列：所有写操作串行化，避免 SQLITE_BUSY。
 */
export class WriteQueue {
  private readonly queue = new PQueue({ concurrency: 1 });

  /**
   * 串行执行一个写任务。
   * @param task 写任务
   */
  async run<T>(task: () => Promise<T>): Promise<T> {
    const result = await this.queue.add(task);
    return result as T;
  }
}

/**
 * 校验必须存在的环境变量，缺失时抛出清晰错误（启动即失败）。
 * @param keys 环境变量名列表
 */
export function requireEnv(keys: string[]): void {
  const missing = keys.filter((key) => !process.env[key]);
  if (missing.length > 0) {
    throw new Error(`缺少必需的环境变量：${missing.join(', ')}（参考 .env.example）`);
  }
}
