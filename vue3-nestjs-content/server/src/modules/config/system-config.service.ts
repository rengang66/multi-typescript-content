import { BadRequestException, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { decryptText, deriveAesKey, encryptText } from '../../common/utils/crypto';

/** 加密配置项的脱敏占位符 */
const MASK_VALUE = '******';

/** 内存缓存项 */
interface CachedConfig {
  key: string;
  value: string;
  group: string | null;
  description: string | null;
  encrypted: boolean;
}

/** 配置更新入参 */
export interface UpdateSystemConfigItem {
  key: string;
  value: string | number | boolean;
  group?: string;
  description?: string;
  encrypted?: boolean;
}

/** 配置展示项（加密值已脱敏） */
export interface SystemConfigView {
  key: string;
  value: string;
  group: string | null;
  description: string | null;
  encrypted: boolean;
}

/**
 * 系统配置服务：SystemConfig KV 全量内存缓存，写入后立即刷新（热更新），敏感值 AES 加解密。
 */
@Injectable()
export class SystemConfigService implements OnModuleInit {
  private readonly logger = new Logger(SystemConfigService.name);
  private readonly cache = new Map<string, CachedConfig>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  /** 启动时全量加载配置（表不存在时仅告警，不阻断启动） */
  async onModuleInit(): Promise<void> {
    await this.reload();
  }

  /** 全量重载配置到内存缓存 */
  async reload(): Promise<void> {
    try {
      const rows = await this.prisma.systemConfig.findMany();
      this.cache.clear();
      rows.forEach((row) => {
        this.cache.set(row.key, {
          key: row.key,
          value: row.value,
          group: row.group,
          description: row.description,
          encrypted: row.encrypted,
        });
      });
      this.logger.log(`系统配置已加载：${rows.length} 项`);
    } catch (error) {
      this.logger.warn(`系统配置加载失败：${(error as Error).message}`);
    }
  }

  /**
   * 获取当前 AES 密钥（来自环境配置 CONFIG_AES_KEY）。
   */
  private aesKey(): Buffer {
    return deriveAesKey(this.config.get<string>('aesKey'));
  }

  /**
   * 解密缓存项，非加密项原样返回。
   * @param item 缓存项
   */
  private decode(item: CachedConfig): string {
    if (!item.encrypted) return item.value;
    return decryptText(item.value, this.aesKey());
  }

  /**
   * 读取配置值（加密项自动解密）。
   * @param key 配置键
   * @param fallback 缺失时的兜底值
   */
  get(key: string, fallback = ''): string {
    const item = this.cache.get(key);
    if (!item) return fallback;
    const value = this.decode(item);
    return value === '' ? fallback : value;
  }

  /**
   * 读取数字配置。
   * @param key 配置键
   * @param fallback 无法解析时的兜底值
   */
  getNumber(key: string, fallback = 0): number {
    const raw = this.get(key, '');
    if (raw === '') return fallback;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : fallback;
  }

  /**
   * 读取布尔配置（true/1/yes/on 视为真，false/0/no/off 视为假）。
   * @param key 配置键
   * @param fallback 无法识别时的兜底值
   */
  getBoolean(key: string, fallback = false): boolean {
    const raw = this.get(key, '').trim().toLowerCase();
    if (['true', '1', 'yes', 'on'].includes(raw)) return true;
    if (['false', '0', 'no', 'off'].includes(raw)) return false;
    return fallback;
  }

  /**
   * 列出配置（加密项值脱敏为 ******）。
   * @param group 分组过滤，可选
   */
  list(group?: string): SystemConfigView[] {
    return [...this.cache.values()]
      .filter((item) => !group || item.group === group)
      .sort((a, b) => (a.group ?? '').localeCompare(b.group ?? '') || a.key.localeCompare(b.key))
      .map((item) => this.toView(item));
  }

  /**
   * 批量更新配置：encrypted=true 时使用 AES 落密文，完成后刷新缓存。
   * @param items 配置项列表
   */
  async updateMany(items: UpdateSystemConfigItem[]): Promise<SystemConfigView[]> {
    if (!items?.length) throw new BadRequestException('配置项不能为空');
    const key = this.aesKey();

    await this.prisma.$transaction(async (tx) => {
      for (const item of items) {
        const existing = this.cache.get(item.key);
        const encrypted = item.encrypted ?? existing?.encrypted ?? false;
        // 前端回传脱敏值或空值时保留原有密文，避免误清空密钥类配置
        const keepSecret =
          Boolean(existing?.encrypted) && (String(item.value) === MASK_VALUE || String(item.value) === '');
        const rowValue = keepSecret
          ? (existing as CachedConfig).value
          : encrypted
            ? encryptText(String(item.value), key)
            : String(item.value);
        const data = {
          value: rowValue,
          encrypted,
          group: item.group ?? existing?.group ?? null,
          description: item.description ?? existing?.description ?? null,
        };
        await tx.systemConfig.upsert({
          where: { key: item.key },
          create: { key: item.key, ...data },
          update: data,
        });
      }
    });

    await this.reload();
    return this.list();
  }

  /**
   * 读取并解密敏感配置（不存在或解密失败返回空串）。
   * @param key 配置键
   */
  getSecret(key: string): string {
    const item = this.cache.get(key);
    if (!item) return '';
    return this.decode(item);
  }

  /**
   * 缓存项转展示项，加密值脱敏。
   * @param item 缓存项
   */
  private toView(item: CachedConfig): SystemConfigView {
    return {
      key: item.key,
      value: item.encrypted ? MASK_VALUE : item.value,
      group: item.group,
      description: item.description,
      encrypted: item.encrypted,
    };
  }
}
