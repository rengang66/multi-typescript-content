import { Controller, Get, HttpException, HttpStatus } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { statfsSync } from 'fs';
import { PrismaService } from '../../prisma/prisma.service';
import { Public } from '../../common/decorators';

/**
 * 健康检查接口：DB ping、磁盘空间、版本与运行时长。
 */
@ApiTags('健康检查')
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  /** 探活接口：DB 正常返回 200，异常返回 503 */
  @Public()
  @Get()
  @ApiOperation({ summary: '健康检查' })
  async check() {
    const dbOk = await this.prisma.ping();
    const disk = this.readDiskUsage();
    const payload = {
      status: dbOk ? 'ok' : 'error',
      database: dbOk ? 'up' : 'down',
      disk,
      version: process.env.APP_VERSION ?? '1.0.0',
      uptime: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    };
    if (!dbOk) {
      throw new HttpException(payload, HttpStatus.SERVICE_UNAVAILABLE);
    }
    return payload;
  }

  /** 读取当前磁盘可用空间（失败时返回 null） */
  private readDiskUsage(): { free: number; total: number } | null {
    try {
      const stats = statfsSync(process.cwd());
      return { free: stats.bavail * stats.bsize, total: stats.blocks * stats.bsize };
    } catch {
      return null;
    }
  }
}
