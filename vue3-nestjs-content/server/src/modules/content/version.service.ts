import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { parseJson } from '../../common/utils/json-field';
import { DataScopeService } from '../data-scope/data-scope.service';
import { AuthUser } from '../../common/types';

/** 版本保留上限 */
const MAX_VERSIONS = 20;

/** 快照字段（回滚只恢复这些字段） */
const SNAPSHOT_FIELDS = [
  'title',
  'subtitle',
  'summary',
  'coverUrl',
  'body',
  'bodyFormat',
  'seoTitle',
  'seoKeywords',
  'seoDescription',
  'weight',
  'topFlag',
  'recommendFlag',
  'extFields',
] as const;

/**
 * 版本管理服务：快照、diff、回滚与裁剪。
 */
@Injectable()
export class VersionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly dataScope: DataScopeService,
  ) {}

  /**
   * 事务内写入版本快照并裁剪到 20 条。
   * @param tx 事务客户端
   * @param content 内容对象
   * @param createdBy 操作人
   */
  async createSnapshot(tx: Prisma.TransactionClient, content: Record<string, any>, createdBy: string): Promise<number> {
    const last = await tx.contentVersion.findFirst({
      where: { contentId: content.id },
      orderBy: { version: 'desc' },
      select: { version: true },
    });
    const version = (last?.version ?? 0) + 1;
    const snapshot: Record<string, unknown> = { id: content.id };
    SNAPSHOT_FIELDS.forEach((field) => {
      snapshot[field] = content[field] ?? null;
    });
    await tx.contentVersion.create({
      data: { contentId: content.id, version, snapshot: JSON.stringify(snapshot), createdBy },
    });
    const versions = await tx.contentVersion.findMany({
      where: { contentId: content.id },
      orderBy: { version: 'asc' },
      select: { id: true },
    });
    if (versions.length > MAX_VERSIONS) {
      await tx.contentVersion.deleteMany({
        where: { id: { in: versions.slice(0, versions.length - MAX_VERSIONS).map((item) => item.id) } },
      });
    }
    return version;
  }

  /**
   * 版本列表。
   * @param contentId 内容 id
   * @param user 当前用户
   */
  async list(contentId: string, user: AuthUser) {
    await this.ensureAccessible(contentId, user);
    return this.prisma.contentVersion.findMany({
      where: { contentId },
      orderBy: { version: 'desc' },
      select: { id: true, version: true, createdBy: true, createdAt: true },
    });
  }

  /**
   * 比较两个版本，返回字段级差异。
   * @param contentId 内容 id
   * @param fromVersion 起始版本
   * @param toVersion 目标版本
   * @param user 当前用户
   */
  async diff(contentId: string, fromVersion: number, toVersion: number, user: AuthUser) {
    await this.ensureAccessible(contentId, user);
    const [from, to] = await this.prisma.$transaction([
      this.prisma.contentVersion.findUnique({ where: { contentId_version: { contentId, version: fromVersion } } }),
      this.prisma.contentVersion.findUnique({ where: { contentId_version: { contentId, version: toVersion } } }),
    ]);
    if (!from || !to) throw new NotFoundException('指定版本不存在');
    const fromData = parseJson<Record<string, unknown>>(from.snapshot, {});
    const toData = parseJson<Record<string, unknown>>(to.snapshot, {});
    const keys = new Set([...Object.keys(fromData), ...Object.keys(toData)]);
    const changes: Array<{ field: string; before: unknown; after: unknown }> = [];
    keys.forEach((key) => {
      const before = fromData[key] ?? null;
      const after = toData[key] ?? null;
      if (JSON.stringify(before) !== JSON.stringify(after)) {
        changes.push({ field: key, before, after });
      }
    });
    return { fromVersion, toVersion, changes };
  }

  /**
   * 回滚到指定版本：写回快照并生成新版本。
   * @param contentId 内容 id
   * @param version 目标版本号
   * @param user 当前用户
   */
  async rollback(contentId: string, version: number, user: AuthUser) {
    await this.ensureAccessible(contentId, user);
    const target = await this.prisma.contentVersion.findUnique({
      where: { contentId_version: { contentId, version } },
    });
    if (!target) throw new NotFoundException('指定版本不存在');
    const snapshot = parseJson<Record<string, any>>(target.snapshot, {});
    const updated = await this.prisma.$transaction(async (tx) => {
      const content = await tx.content.update({
        where: { id: contentId },
        data: {
          title: snapshot.title ?? undefined,
          subtitle: snapshot.subtitle ?? undefined,
          summary: snapshot.summary ?? undefined,
          coverUrl: snapshot.coverUrl ?? undefined,
          body: snapshot.body ?? undefined,
          bodyFormat: snapshot.bodyFormat ?? undefined,
          seoTitle: snapshot.seoTitle ?? undefined,
          seoKeywords: snapshot.seoKeywords ?? undefined,
          seoDescription: snapshot.seoDescription ?? undefined,
          weight: snapshot.weight ?? undefined,
          topFlag: snapshot.topFlag ?? undefined,
          recommendFlag: snapshot.recommendFlag ?? undefined,
          extFields: snapshot.extFields ?? undefined,
          updatedBy: user.id,
        },
      });
      await this.createSnapshot(tx, content, user.id);
      return content;
    });
    return { success: true, contentId: updated.id, version: updated.updatedAt };
  }

  /**
   * 校验内容存在且在当前用户数据范围内。
   * @param contentId 内容 id
   * @param user 当前用户
   */
  private async ensureAccessible(contentId: string, user: AuthUser): Promise<void> {
    const scope = await this.dataScope.buildWhere(user, {});
    const content = await this.prisma.content.findFirst({
      where: { AND: [{ id: contentId, deletedAt: null }, scope] },
      select: { id: true },
    });
    if (!content) throw new BadRequestException('内容不存在或无权访问');
  }
}
