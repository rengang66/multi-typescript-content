import { Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  buildDataScopeWhere,
  extractMediaIds,
  parseJson,
  sanitizeRichText,
  stripHtml,
  type AuthUser,
  type PageQuery,
} from '../../common/src';
import { bizError } from '../../common/src';
import { ContentModelValidator } from './content-model.validator';
import { ContentModelService } from './content-model.service';
import { ContentPrismaService } from './prisma/content.prisma.service';
import { SensitiveService } from './sensitive.service';
import { pageArgs, pageResult } from '../../common/src';

/** 内容写入入参 */
export interface ContentInput {
  siteId: string;
  categoryId: string;
  modelId: string;
  type: string;
  title: string;
  subtitle?: string | null;
  summary?: string | null;
  coverUrl?: string | null;
  author?: string | null;
  source?: string | null;
  body?: string | null;
  bodyFormat?: string;
  seoTitle?: string | null;
  seoKeywords?: string | null;
  seoDescription?: string | null;
  urlAlias?: string | null;
  isOriginal?: boolean;
  weight?: number;
  isTop?: boolean;
  isRecommend?: boolean;
  extFields?: Record<string, unknown> | null;
  publishAt?: string | Date | null;
  tagIds?: string[];
}

/** 列表过滤条件 */
export interface ContentListQuery extends PageQuery {
  siteId?: string;
  categoryId?: string;
  status?: string;
  keyword?: string;
}

/**
 * 内容服务：CRUD、草稿、检索、标签同步与媒体引用同步。
 */
@Injectable()
export class ContentService {
  private readonly logger = new Logger(ContentService.name);

  constructor(
    private readonly prisma: ContentPrismaService,
    private readonly models: ContentModelService,
    private readonly modelValidator: ContentModelValidator,
    private readonly sensitive: SensitiveService,
    private readonly events: EventEmitter2,
  ) {}

  /**
   * 内容分页列表（合并数据权限）。
   * @param query 过滤条件
   * @param user 当前用户
   */
  async list(query: ContentListQuery, user: AuthUser) {
    const scopeWhere = buildDataScopeWhere(user.dataScope, user.scopeValue, user.id);
    const where = {
      deletedAt: null,
      ...scopeWhere,
      ...(query.siteId ? { siteId: query.siteId } : {}),
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.keyword
        ? { OR: [{ title: { contains: query.keyword } }, { summary: { contains: query.keyword } }] }
        : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.content.findMany({ where, orderBy: [{ isTop: 'desc' }, { updatedAt: 'desc' }], ...pageArgs(query) }),
      this.prisma.content.count({ where }),
    ]);

    const tagMap = await this.loadTagIds(rows.map((row) => row.id));
    const list = rows.map((row) => this.toListItem(row, tagMap.get(row.id) ?? []));
    return pageResult(list, total, query);
  }

  /**
   * 内容详情（含标签与扩展字段）。
   * @param id 内容 id
   * @param user 当前用户
   */
  async detail(id: string, user: AuthUser) {
    const scopeWhere = buildDataScopeWhere(user.dataScope, user.scopeValue, user.id);
    const content = await this.prisma.content.findFirst({ where: { id, deletedAt: null, ...scopeWhere } });
    if (!content) throw bizError.notFound('error.content.notFound');
    const tagMap = await this.loadTagIds([id]);
    return this.toListItem(content, tagMap.get(id) ?? []);
  }

  /**
   * 创建内容（校验动态字段并清洗富文本）。
   * @param input 内容
   * @param user 当前用户
   */
  async create(input: ContentInput, user: AuthUser) {
    const fields = await this.models.fieldsOf(input.modelId);
    this.modelValidator.validate(fields, input.extFields ?? null);
    const body = input.body ? this.prepareBody(input.body, input.bodyFormat ?? 'HTML') : null;

    const content = await this.prisma.write(() =>
      this.prisma.content.create({
        data: {
          siteId: input.siteId,
          categoryId: input.categoryId,
          modelId: input.modelId,
          type: input.type,
          title: input.title,
          subtitle: input.subtitle ?? null,
          summary: input.summary ?? (body ? stripHtml(body).slice(0, 120) : null),
          coverUrl: input.coverUrl ?? null,
          author: input.author ?? null,
          source: input.source ?? null,
          body,
          bodyFormat: input.bodyFormat ?? 'HTML',
          seoTitle: input.seoTitle ?? null,
          seoKeywords: input.seoKeywords ?? null,
          seoDescription: input.seoDescription ?? null,
          urlAlias: input.urlAlias ?? null,
          isOriginal: input.isOriginal ?? true,
          weight: input.weight ?? 0,
          isTop: input.isTop ?? false,
          isRecommend: input.isRecommend ?? false,
          extFields: input.extFields ? JSON.stringify(input.extFields) : null,
          publishAt: input.publishAt ? new Date(input.publishAt) : null,
          creatorId: user.id,
          status: 'DRAFT',
        },
      }),
    );
    if (input.tagIds) await this.syncTags(content.id, input.tagIds);
    this.emitMediaSync(content.id, body);
    return { id: content.id };
  }

  /**
   * 全量更新内容。
   * @param id 内容 id
   * @param input 更新字段
   * @param user 当前用户
   */
  async update(id: string, input: Partial<ContentInput>, user: AuthUser) {
    const content = await this.detail(id, user);
    const modelId = input.modelId ?? String(content.modelId);
    if (input.extFields !== undefined) {
      const fields = await this.models.fieldsOf(modelId);
      this.modelValidator.validate(fields, input.extFields);
    }
    const body =
      input.body !== undefined
        ? this.prepareBody(input.body ?? '', input.bodyFormat ?? String(content.bodyFormat))
        : undefined;

    await this.prisma.write(() =>
      this.prisma.content.update({
        where: { id },
        data: {
          title: input.title,
          subtitle: input.subtitle,
          summary: input.summary,
          coverUrl: input.coverUrl,
          author: input.author,
          source: input.source,
          body,
          bodyFormat: input.bodyFormat,
          seoTitle: input.seoTitle,
          seoKeywords: input.seoKeywords,
          seoDescription: input.seoDescription,
          urlAlias: input.urlAlias,
          isOriginal: input.isOriginal,
          weight: input.weight,
          isTop: input.isTop,
          isRecommend: input.isRecommend,
          extFields: input.extFields === undefined ? undefined : input.extFields === null ? null : JSON.stringify(input.extFields),
          publishAt: input.publishAt === undefined ? undefined : input.publishAt ? new Date(input.publishAt) : null,
        },
      }),
    );
    if (input.tagIds) await this.syncTags(id, input.tagIds);
    if (body !== undefined) this.emitMediaSync(id, body);
    return { success: true };
  }

  /**
   * 草稿保存：仅更新内容，不升版本、不改状态。
   * @param id 内容 id
   * @param input 更新字段
   * @param user 当前用户
   */
  async saveDraft(id: string, input: Partial<ContentInput>, user: AuthUser) {
    await this.detail(id, user);
    const body = input.body !== undefined ? this.prepareBody(input.body ?? '', input.bodyFormat ?? 'HTML') : undefined;
    await this.prisma.write(() =>
      this.prisma.content.update({
        where: { id },
        data: {
          title: input.title,
          subtitle: input.subtitle,
          summary: input.summary,
          body,
          coverUrl: input.coverUrl,
          extFields: input.extFields === undefined ? undefined : input.extFields === null ? null : JSON.stringify(input.extFields),
        },
      }),
    );
    if (body !== undefined) this.emitMediaSync(id, body);
    return { success: true, version: (await this.prisma.content.findUnique({ where: { id } }))?.currentVersion };
  }

  /**
   * 软删除内容（保留数据以便恢复与审计）。
   * @param id 内容 id
   * @param user 当前用户
   */
  async remove(id: string, user: AuthUser) {
    await this.detail(id, user);
    await this.prisma.write(() => this.prisma.content.update({ where: { id }, data: { deletedAt: new Date() } }));
    return { success: true };
  }

  /**
   * FTS5 全文检索（失败时回退 LIKE）。
   * @param keyword 关键词
   * @param query 分页
   */
  async search(keyword: string, query: PageQuery) {
    const offset = (query.page - 1) * query.pageSize;
    try {
      const rows = await this.prisma.$queryRawUnsafe<
        Array<{ content_id: string; title_hl: string; body_hl: string }>
      >(
        `SELECT content_id,
                snippet(content_fts, 0, '<em>', '</em>', '…', 12) AS title_hl,
                snippet(content_fts, 1, '<em>', '</em>', '…', 24) AS body_hl
         FROM content_fts
         WHERE content_fts MATCH ?
         ORDER BY rank
         LIMIT ? OFFSET ?`,
        keyword,
        query.pageSize,
        offset,
      );
      const ids = rows.map((row) => row.content_id);
      const contents = ids.length
        ? await this.prisma.content.findMany({ where: { id: { in: ids }, deletedAt: null } })
        : [];
      const contentMap = new Map(contents.map((item) => [item.id, item]));
      const list = rows
        .filter((row) => contentMap.has(row.content_id))
        .map((row) => ({
          ...this.toListItem(contentMap.get(row.content_id)!, []),
          titleHighlight: row.title_hl,
          bodyHighlight: row.body_hl,
        }));
      return pageResult(list, list.length, query);
    } catch (error) {
      this.logger.warn(`FTS5 检索不可用，回退 LIKE：${(error as Error).message}`);
      const where = { deletedAt: null, title: { contains: keyword } };
      const [rows, total] = await Promise.all([
        this.prisma.content.findMany({ where, ...pageArgs(query) }),
        this.prisma.content.count({ where }),
      ]);
      return pageResult(rows.map((row) => this.toListItem(row, [])), total, query);
    }
  }

  /**
   * 敏感词检测。
   * @param text 待检测文本
   */
  checkSensitive(text: string) {
    return this.sensitive.check(text);
  }

  /**
   * 发布所需的内容快照（供 publish 模块使用）。
   * @param id 内容 id
   */
  async snapshotForPublish(id: string) {
    const content = await this.prisma.content.findUnique({ where: { id } });
    if (!content || content.deletedAt) throw bizError.notFound('error.content.notFound');
    const tagIds = (await this.loadTagIds([id])).get(id) ?? [];
    return { ...content, tagIds };
  }

  /**
   * 同步内容标签并回写 FTS tags 列。
   * @param contentId 内容 id
   * @param tagIds 标签 id
   */
  async syncTags(contentId: string, tagIds: string[]): Promise<void> {
    await this.prisma.write(async () => {
      await this.prisma.contentTag.deleteMany({ where: { contentId } });
      if (tagIds.length > 0) {
        await this.prisma.contentTag.createMany({ data: tagIds.map((tagId) => ({ contentId, tagId })) });
      }
    });
    await this.refreshTagUsage(tagIds);
    await this.updateFtsTags(contentId);
  }

  /**
   * 刷新标签使用计数。
   * @param tagIds 标签 id
   */
  private async refreshTagUsage(tagIds: string[]): Promise<void> {
    for (const tagId of tagIds) {
      const useCount = await this.prisma.contentTag.count({ where: { tagId } });
      await this.prisma.write(() => this.prisma.tag.update({ where: { id: tagId }, data: { useCount } }));
    }
  }

  /**
   * 把标签名同步到 FTS（参数化 SQL，禁止字符串拼接）。
   * @param contentId 内容 id
   */
  private async updateFtsTags(contentId: string): Promise<void> {
    try {
      const links = await this.prisma.contentTag.findMany({ where: { contentId } });
      const tags = links.length
        ? await this.prisma.tag.findMany({ where: { id: { in: links.map((link) => link.tagId) } } })
        : [];
      await this.prisma.$executeRawUnsafe(
        'UPDATE content_fts SET tags = ? WHERE content_id = ?',
        tags.map((tag) => tag.name).join(' '),
        contentId,
      );
    } catch (error) {
      this.logger.warn(`同步 FTS 标签失败：${(error as Error).message}`);
    }
  }

  /**
   * 通知 media 模块同步引用（解耦，避免跨模块直接依赖）。
   * @param contentId 内容 id
   * @param body 正文
   */
  private emitMediaSync(contentId: string, body: string | null): void {
    this.events.emit('media.references.sync', {
      refType: 'CONTENT',
      refId: contentId,
      mediaIds: extractMediaIds(body),
    });
  }

  /**
   * 富文本清洗（HTML 模式）或 Markdown 原样保留。
   * @param body 正文
   * @param format 正文格式
   */
  private prepareBody(body: string, format: string): string {
    return format === 'MARKDOWN' ? body : sanitizeRichText(body);
  }

  /**
   * 批量读取内容的标签 id。
   * @param contentIds 内容 id 列表
   */
  private async loadTagIds(contentIds: string[]): Promise<Map<string, string[]>> {
    const map = new Map<string, string[]>();
    if (contentIds.length === 0) return map;
    const links = await this.prisma.contentTag.findMany({ where: { contentId: { in: contentIds } } });
    for (const link of links) {
      const list = map.get(link.contentId) ?? [];
      list.push(link.tagId);
      map.set(link.contentId, list);
    }
    return map;
  }

  /**
   * 行对象转列表项（extFields 解析为对象）。
   * @param row 数据库行
   * @param tagIds 标签 id
   */
  private toListItem(
    row: Record<string, unknown>,
    tagIds: string[],
  ): Record<string, unknown> & { extFields: Record<string, unknown> | null; tagIds: string[] } {
    return { ...row, extFields: parseJson<Record<string, unknown> | null>(row.extFields as string | null, null), tagIds };
  }
}
