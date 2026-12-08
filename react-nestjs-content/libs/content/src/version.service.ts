import { Injectable } from '@nestjs/common';
import { BusinessException, diffObjects, parseJsonObject } from '../../common/src';
import { CONTENT_ERRORS } from './content.constants';
import { ContentPrismaService } from './prisma/content.prisma.service';

/** 快照字段（版本对比时参与比较） */
const SNAPSHOT_FIELDS = [
  'title',
  'subtitle',
  'summary',
  'coverUrl',
  'author',
  'source',
  'body',
  'bodyFormat',
  'seoTitle',
  'seoKeywords',
  'seoDescription',
  'urlAlias',
  'isOriginal',
  'weight',
  'isTop',
  'isRecommend',
  'extFields',
  'status',
];

/**
 * 版本服务：显式存版本、差异对比、回滚与过期清理。
 */
@Injectable()
export class VersionService {
  constructor(private readonly prisma: ContentPrismaService) {}

  /**
   * 保存一个版本（currentVersion+1，快照为全量 JSON）。
   * @param contentId 内容 id
   * @param operatorId 操作人
   * @param tagIds 标签 id（写入快照）
   */
  async saveVersion(contentId: string, operatorId: string, tagIds: string[] = []): Promise<{ version: number }> {
    const content = await this.prisma.content.findUnique({ where: { id: contentId } });
    if (!content || content.deletedAt) throw new BusinessException(CONTENT_ERRORS.VERSION_NOT_FOUND, 'error.content.notFound', 404);

    const nextVersion = content.currentVersion + 1;
    const snapshot = JSON.stringify({ ...content, tagIds, extFields: parseJsonObject(content.extFields) });

    await this.prisma.write(async () => {
      await this.prisma.contentVersion.create({
        data: { contentId, version: nextVersion, snapshot, operatorId },
      });
      await this.prisma.content.update({ where: { id: contentId }, data: { currentVersion: nextVersion } });
    });
    return { version: nextVersion };
  }

  /**
   * 版本列表（不含快照正文）。
   * @param contentId 内容 id
   */
  async list(contentId: string) {
    const versions = await this.prisma.contentVersion.findMany({
      where: { contentId },
      orderBy: { version: 'desc' },
      select: { id: true, version: true, operatorId: true, createdAt: true },
    });
    return versions;
  }

  /**
   * 计算两个版本的字段级差异。
   * @param contentId 内容 id
   * @param from 起始版本
   * @param to 结束版本
   */
  async diff(contentId: string, from: number, to: number) {
    const [fromVersion, toVersion] = await Promise.all([
      this.prisma.contentVersion.findUnique({ where: { contentId_version: { contentId, version: from } } }),
      this.prisma.contentVersion.findUnique({ where: { contentId_version: { contentId, version: to } } }),
    ]);
    if (!fromVersion || !toVersion) {
      throw new BusinessException(CONTENT_ERRORS.VERSION_NOT_FOUND, 'error.content.versionNotFound', 404);
    }
    return diffObjects(
      JSON.parse(fromVersion.snapshot) as Record<string, unknown>,
      JSON.parse(toVersion.snapshot) as Record<string, unknown>,
      SNAPSHOT_FIELDS,
    );
  }

  /**
   * 回滚到指定版本：以快照覆盖内容并生成新版本。
   * @param contentId 内容 id
   * @param version 目标版本
   * @param operatorId 操作人
   */
  async rollback(contentId: string, version: number, operatorId: string): Promise<{ version: number }> {
    const record = await this.prisma.contentVersion.findUnique({
      where: { contentId_version: { contentId, version } },
    });
    if (!record) throw new BusinessException(CONTENT_ERRORS.VERSION_NOT_FOUND, 'error.content.versionNotFound', 404);

    const snapshot = JSON.parse(record.snapshot) as Record<string, unknown>;
    const content = await this.prisma.content.findUnique({ where: { id: contentId } });
    if (!content) throw new BusinessException(CONTENT_ERRORS.VERSION_NOT_FOUND, 'error.content.notFound', 404);

    const nextVersion = content.currentVersion + 1;
    const data = {
      title: String(snapshot.title ?? content.title),
      subtitle: (snapshot.subtitle as string | null) ?? null,
      summary: (snapshot.summary as string | null) ?? null,
      coverUrl: (snapshot.coverUrl as string | null) ?? null,
      author: (snapshot.author as string | null) ?? null,
      source: (snapshot.source as string | null) ?? null,
      body: (snapshot.body as string | null) ?? null,
      bodyFormat: String(snapshot.bodyFormat ?? content.bodyFormat),
      seoTitle: (snapshot.seoTitle as string | null) ?? null,
      seoKeywords: (snapshot.seoKeywords as string | null) ?? null,
      seoDescription: (snapshot.seoDescription as string | null) ?? null,
      urlAlias: (snapshot.urlAlias as string | null) ?? null,
      isOriginal: Boolean(snapshot.isOriginal ?? true),
      weight: Number(snapshot.weight ?? 0),
      isTop: Boolean(snapshot.isTop ?? false),
      isRecommend: Boolean(snapshot.isRecommend ?? false),
      extFields:
        snapshot.extFields === undefined || snapshot.extFields === null
          ? null
          : typeof snapshot.extFields === 'string'
            ? snapshot.extFields
            : JSON.stringify(snapshot.extFields),
      currentVersion: nextVersion,
    };

    await this.prisma.write(async () => {
      await this.prisma.content.update({ where: { id: contentId }, data });
      await this.prisma.contentVersion.create({
        data: {
          contentId,
          version: nextVersion,
          snapshot: JSON.stringify({ ...content, ...data }),
          operatorId,
        },
      });
    });
    return { version: nextVersion };
  }

  /**
   * 清理超出保留数量的旧版本（默认保留 20 个）。
   * @param contentId 可选，指定内容；不传则清理全部内容
   * @param keep 保留数量
   */
  async cleanup(keep = 20, contentId?: string): Promise<number> {
    const contents = contentId
      ? [{ id: contentId }]
      : await this.prisma.content.findMany({ select: { id: true } });
    let removed = 0;
    for (const item of contents) {
      const versions = await this.prisma.contentVersion.findMany({
        where: { contentId: item.id },
        orderBy: { version: 'desc' },
        select: { id: true },
        skip: keep,
      });
      if (versions.length === 0) continue;
      const result = await this.prisma.write(() =>
        this.prisma.contentVersion.deleteMany({ where: { id: { in: versions.map((v) => v.id) } } }),
      );
      removed += result.count;
    }
    return removed;
  }
}
