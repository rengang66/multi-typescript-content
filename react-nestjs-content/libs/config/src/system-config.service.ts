import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  BusinessException,
  decryptText,
  deriveAesKey,
  encryptText,
} from '../../common/src';
import { ConfigPrismaService } from './prisma/config.prisma.service';

/** 配置项 */
export interface ConfigItem {
  key: string;
  value: string;
  group: string;
  encrypted: boolean;
}

/**
 * 系统配置服务：加密存储、内存缓存与热更新（config.changed 事件）。
 */
@Injectable()
export class SystemConfigService implements OnModuleInit {
  private readonly logger = new Logger(SystemConfigService.name);
  private cache = new Map<string, string>();
  private aesKey: Buffer = deriveAesKey(process.env.ENCRYPT_KEY);

  constructor(
    private readonly prisma: ConfigPrismaService,
    private readonly events: EventEmitter2,
  ) {}

  /** 启动校验 ENCRYPT_KEY 并载入缓存 */
  async onModuleInit(): Promise<void> {
    const raw = process.env.ENCRYPT_KEY;
    if (!raw || raw.length < 32) {
      throw new Error('ENCRYPT_KEY 缺失或长度不足 32 字符，拒绝启动（参考 .env.example）');
    }
    this.aesKey = deriveAesKey(raw);
    await this.reload();
  }

  /** 从数据库重新载入内存缓存（仅明文项；加密项解密后缓存） */
  async reload(): Promise<void> {
    const rows = await this.prisma.systemConfig.findMany();
    const next = new Map<string, string>();
    for (const row of rows) {
      next.set(row.key, row.encrypted ? decryptText(row.value, this.aesKey) : row.value);
    }
    this.cache = next;
  }

  /**
   * 读取配置（同步，来自内存缓存）。
   * @param key 配置键
   * @param fallback 兜底值
   */
  get(key: string, fallback = ''): string {
    return this.cache.get(key) ?? fallback;
  }

  /**
   * 读取数字配置。
   * @param key 配置键
   * @param fallback 兜底值
   */
  getNumber(key: string, fallback: number): number {
    const value = Number(this.get(key, String(fallback)));
    return Number.isFinite(value) ? value : fallback;
  }

  /**
   * 读取布尔配置。
   * @param key 配置键
   * @param fallback 兜底值
   */
  getBoolean(key: string, fallback: boolean): boolean {
    const value = this.get(key, String(fallback));
    return value === 'true' || value === '1';
  }

  /**
   * 列出配置（默认脱敏加密项）。
   * @param group 分组，可选
   * @param reveal 是否返回解密后的明文
   */
  async list(group?: string, reveal = false): Promise<Array<ConfigItem & { masked: boolean }>> {
    const rows = await this.prisma.systemConfig.findMany({
      where: group ? { group } : undefined,
      orderBy: [{ group: 'asc' }, { key: 'asc' }],
    });
    return rows.map((row) => ({
      key: row.key,
      group: row.group,
      encrypted: row.encrypted,
      masked: row.encrypted && !reveal,
      value: row.encrypted && !reveal ? '******' : row.encrypted ? decryptText(row.value, this.aesKey) : row.value,
    }));
  }

  /**
   * 批量写入配置并广播热更新。
   * @param items 配置项
   */
  async upsert(items: Array<{ key: string; value: string; group: string; encrypted?: boolean }>): Promise<void> {
    if (!items.length) return;
    const changed: string[] = [];
    await this.prisma.write(async () => {
      for (const item of items) {
        const encrypted = item.encrypted ?? false;
        const value = encrypted ? encryptText(item.value, this.aesKey) : item.value;
        await this.prisma.systemConfig.upsert({
          where: { key: item.key },
          create: { key: item.key, value, group: item.group, encrypted },
          update: { value, group: item.group, encrypted },
        });
        changed.push(item.key);
      }
    });
    await this.reload();
    this.events.emit('config.changed', changed);
    this.logger.log(`配置已更新：${changed.join(', ')}`);
  }

  /**
   * 读取解密后的配置值（用于 OIDC clientSecret 等服务端内部使用）。
   * @param key 配置键
   */
  getSecret(key: string): string {
    return this.cache.get(key) ?? '';
  }

  /**
   * 断言配置项存在，否则抛出 7xxxx 错误。
   * @param keys 配置键
   */
  assertPresent(keys: string[]): void {
    const missing = keys.filter((key) => !this.cache.get(key));
    if (missing.length > 0) {
      throw new BusinessException(70001, 'error.config.missingKey', 400, { keys: missing });
    }
  }
}
