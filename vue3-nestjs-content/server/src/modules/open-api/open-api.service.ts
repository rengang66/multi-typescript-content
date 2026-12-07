import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { hmacSha256, safeEqual } from '../../common/utils/crypto';
import { parsePagination, buildPageResult } from '../../common/utils/pagination';
import { CONTENT_STATUS, PUBLISH_STATUS } from '../../common/constants/status';

/** 限流窗口记录 */
interface RateWindow {
  start: number;
  count: number;
}

/**
 * 开放 API 服务：签名校验、限流与开放数据查询。
 */
@Injectable()
export class OpenApiService {
  private readonly rateWindows = new Map<string, RateWindow>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  /**
   * 校验开放 API 请求（签名、时间窗、限流）。
   * @param appKey 应用 Key
   * @param timestamp 秒级时间戳
   * @param sign 签名
   */
  async verifyRequest(appKey: string, timestamp: string, sign: string) {
    const app = await this.prisma.openApiApp.findUnique({ where: { appKey } });
    if (!app || app.status !== 'ACTIVE') throw new UnauthorizedException('应用不存在或已停用');

    const window = this.config.get<number>('openApiTimeWindow') ?? 300;
    const ts = Number.parseInt(timestamp, 10);
    if (!Number.isFinite(ts) || Math.abs(Date.now() / 1000 - ts) > window) {
      throw new UnauthorizedException('请求时间戳超出允许范围');
    }
    const expected = hmacSha256(`${appKey}\n${timestamp}`, app.appSecret);
    if (!safeEqual(expected, sign)) throw new UnauthorizedException('签名校验失败');

    this.checkRateLimit(appKey, app.rateLimit);
    return app;
  }

  /**
   * 按应用分钟级限流。
   * @param appKey 应用 Key
   * @param limit 每分钟上限
   */
  private checkRateLimit(appKey: string, limit: number): void {
    const now = Date.now();
    const current = this.rateWindows.get(appKey);
    if (!current || now - current.start >= 60_000) {
      this.rateWindows.set(appKey, { start: now, count: 1 });
      return;
    }
    if (current.count >= limit) {
      throw new UnauthorizedException('请求过于频繁，请稍后再试');
    }
    current.count += 1;
  }

  /**
   * 开放内容查询：仅返回已发布内容。
   * @param query 查询条件
   */
  async listContents(query: Record<string, unknown>) {
    const params = parsePagination(query.page, query.pageSize);
    const where: Record<string, unknown> = { status: CONTENT_STATUS.PUBLISHED, deletedAt: null };
    if (query.categoryId) where.categoryId = query.categoryId;
    if (query.keyword) where.title = { contains: String(query.keyword) };
    const [total, list] = await this.prisma.$transaction([
      this.prisma.content.count({ where }),
      this.prisma.content.findMany({
        where,
        select: {
          id: true,
          title: true,
          summary: true,
          coverUrl: true,
          body: true,
          bodyFormat: true,
          author: true,
          publishedAt: true,
          categoryId: true,
          urlAlias: true,
        },
        orderBy: { publishedAt: 'desc' },
        skip: params.skip,
        take: params.take,
      }),
    ]);
    return buildPageResult(total, list, params);
  }

  /**
   * 第三方发布回调：更新对应发布记录状态。
   * @param body 回调内容
   */
  async handlePublishCallback(body: { contentId: string; channel: string; status?: string; message?: string }) {
    const record = await this.prisma.publishRecord.findFirst({
      where: { contentId: body.contentId, channel: body.channel },
      orderBy: { createdAt: 'desc' },
    });
    if (!record) return { success: false, message: '发布记录不存在' };
    const status = body.status === 'SUCCESS' ? PUBLISH_STATUS.SUCCESS : PUBLISH_STATUS.FAILED;
    await this.prisma.publishRecord.update({
      where: { id: record.id },
      data: { status, message: body.message ?? '第三方回调更新' },
    });
    return { success: true };
  }

  /**
   * 增量同步：返回指定时间后更新的已发布内容。
   * @param since ISO 时间
   */
  async sync(since?: string) {
    const where: Record<string, unknown> = { status: CONTENT_STATUS.PUBLISHED, deletedAt: null };
    if (since) {
      const date = new Date(since);
      if (!Number.isNaN(date.getTime())) where.updatedAt = { gte: date };
    }
    return this.prisma.content.findMany({
      where,
      select: { id: true, title: true, summary: true, updatedAt: true, publishedAt: true },
      orderBy: { updatedAt: 'desc' },
      take: 500,
    });
  }
}
