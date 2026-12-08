import { Controller, Get } from '@nestjs/common';
import { Public, bizError } from '../../../libs/common/src';
import { AuthPrismaService } from '../../../libs/auth/src';
import { ConfigPrismaService } from '../../../libs/config/src';
import { ContentPrismaService } from '../../../libs/content/src';
import { PublishPrismaService } from '../../../libs/publish/src';
import { MediaPrismaService } from '../../../libs/media/src';
import { InteractionPrismaService } from '../../../libs/interaction/src';
import { AnalyticsPrismaService } from '../../../libs/analytics/src';
import fs from 'node:fs/promises';
import { resolveRuntimePath } from '../../../libs/common/src';

/**
 * 健康检查：七个数据库 ping + 媒体目录可写，任一失败返回 503。
 */
@Controller('health')
export class HealthController {
  constructor(
    private readonly authPrisma: AuthPrismaService,
    private readonly configPrisma: ConfigPrismaService,
    private readonly contentPrisma: ContentPrismaService,
    private readonly publishPrisma: PublishPrismaService,
    private readonly mediaPrisma: MediaPrismaService,
    private readonly interactionPrisma: InteractionPrismaService,
    private readonly analyticsPrisma: AnalyticsPrismaService,
  ) {}

  /** 执行健康检查 */
  @Public()
  @Get()
  async check() {
    const checks: Array<[string, () => Promise<boolean>]> = [
      ['auth', () => this.authPrisma.ping()],
      ['config', () => this.configPrisma.ping()],
      ['content', () => this.contentPrisma.ping()],
      ['publish', () => this.publishPrisma.ping()],
      ['media', () => this.mediaPrisma.ping()],
      ['interaction', () => this.interactionPrisma.ping()],
      ['analytics', () => this.analyticsPrisma.ping()],
      [
        'media-storage',
        async () => {
          const dir = resolveRuntimePath('MEDIA_ROOT', 'data/media');
          await fs.mkdir(dir, { recursive: true });
          const probe = `${dir}/.health`;
          await fs.writeFile(probe, 'ok');
          await fs.unlink(probe);
          return true;
        },
      ],
    ];

    const results: Array<{ name: string; ok: boolean }> = [];
    for (const [name, probe] of checks) {
      try {
        results.push({ name, ok: await probe() });
      } catch {
        results.push({ name, ok: false });
      }
    }

    const failed = results.filter((item) => !item.ok);
    if (failed.length > 0) {
      throw bizError.internal('error.health.unavailable');
    }
    return { status: 'ok', checks: results, uptime: Math.round(process.uptime()) };
  }
}
