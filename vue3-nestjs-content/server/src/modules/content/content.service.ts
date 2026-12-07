import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { DataScopeService } from '../data-scope/data-scope.service';
import { ContentModelService } from '../content-model/content-model.service';
import { VersionService } from './version.service';
import { ImportExportService } from './import-export.service';
import { AuditService } from '../audit/audit.service';
import { PublishService } from '../publish/publish.service';
import { MediaService } from '../media/media.service';
import { SensitiveWordService } from '../sensitive-word/sensitive-word.service';
import { AuthUser, BatchResult } from '../../common/types';
import { parsePagination, buildPageResult } from '../../common/utils/pagination';
import { parseJson, stringifyJson } from '../../common/utils/json-field';
import { sanitizeRichText, stripTags } from '../../common/utils/sanitize';
import { assertTransit } from './content-state-machine';
import { BODY_FORMAT, CONTENT_STATUS } from '../../common/constants/status';
import {
  AutosaveContentDto,
  BatchContentDto,
  CreateContentDto,
  QueryContentDto,
  UpdateContentDto,
} from './dto/content.dto';

/** 列表查询字段（不含大字段 body） */
const LIST_SELECT = {
  id: true,
  siteId: true,
  categoryId: true,
  modelId: true,
  title: true,
  subtitle: true,
  summary: true,
  coverUrl: true,
  author: true,
  source: true,
  status: true,
  currentAuditNode: true,
  weight: true,
  topFlag: true,
  recommendFlag: true,
  publishMode: true,
  scheduledAt: true,
  publishedAt: true,
  createdBy: true,
  updatedBy: true,
  createdAt: true,
  updatedAt: true,
  extFields: true,
  category: { select: { id: true, name: true } },
  model: { select: { id: true, name: true, code: true } },
  tags: { include: { tag: true } },
  _count: { select: { versions: true } },
} as const;

/**
 * 内容服务：CRUD、状态机入口、批量、自动保存、导入导出与预览。
 */
@Injectable()
export class ContentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly dataScope: DataScopeService,
    private readonly modelService: ContentModelService,
    private readonly versionService: VersionService,
    private readonly importExportService: ImportExportService,
    private readonly mediaService: MediaService,
    private readonly sensitiveWordService: SensitiveWordService,
    private readonly auditService: AuditService,
    private readonly publishService: PublishService,
  ) {}

  /**
   * 分页查询内容（合并数据权限）。
   * @param query 查询条件
   * @param user 当前用户
   */
  async list(query: QueryContentDto, user: AuthUser) {
    const params = parsePagination(query.page, query.pageSize);
    const baseWhere: Record<string, unknown> = { deletedAt: null };
    if (query.keyword) {
      baseWhere.OR = [{ title: { contains: query.keyword } }, { summary: { contains: query.keyword } }];
    }
    if (query.siteId) baseWhere.siteId = query.siteId;
    if (query.categoryId) baseWhere.categoryId = query.categoryId;
    if (query.modelId) baseWhere.modelId = query.modelId;
    if (query.status) {
      const statuses = query.status.split(',').map((item) => item.trim()).filter(Boolean);
      baseWhere.status = statuses.length > 1 ? { in: statuses } : statuses[0];
    }
    if (query.start || query.end) {
      const createdAt: Record<string, Date> = {};
      if (query.start) createdAt.gte = new Date(query.start);
      if (query.end) createdAt.lte = new Date(query.end);
      baseWhere.createdAt = createdAt;
    }
    const scopeWhere = await this.dataScope.buildWhere(user, {});
    const where = this.dataScope.mergeWhere(baseWhere, scopeWhere);
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.content.count({ where }),
      this.prisma.content.findMany({
        where,
        select: LIST_SELECT,
        orderBy: [{ topFlag: 'desc' }, { weight: 'desc' }, { updatedAt: 'desc' }],
        skip: params.skip,
        take: params.take,
      }),
    ]);
    return buildPageResult(total, rows.map((row) => this.mapContent(row)), params);
  }

  /**
   * 内容详情。
   * @param id 内容 id
   * @param user 当前用户
   */
  async detail(id: string, user: AuthUser) {
    const content = await this.findAccessible(id, user);
    return this.mapContent(content);
  }

  /**
   * 新建内容：事务内写内容与首个版本。
   * @param dto 内容数据
   * @param user 当前用户
   */
  async create(dto: CreateContentDto, user: AuthUser) {
    const category = await this.prisma.category.findUnique({ where: { id: dto.categoryId } });
    if (!category) throw new NotFoundException('栏目不存在');
    if (dto.siteId && dto.siteId !== category.siteId) throw new BadRequestException('栏目不属于指定站点');
    const modelId = dto.modelId ?? category.modelId;
    if (!modelId) throw new BadRequestException('栏目未绑定内容模型，请先配置模型');
    const model = await this.prisma.contentModel.findUnique({ where: { id: modelId } });
    if (!model) throw new NotFoundException('内容模型不存在');

    const extFields = await this.modelService.validateExtFields(modelId, dto.extFields ?? {});
    const bodyFormat = dto.bodyFormat ?? BODY_FORMAT.HTML;
    const body = bodyFormat === BODY_FORMAT.HTML ? sanitizeRichText(dto.body ?? null) : dto.body ?? null;

    const created = await this.prisma.$transaction(async (tx) => {
      const content = await tx.content.create({
        data: {
          siteId: category.siteId,
          categoryId: category.id,
          modelId,
          title: stripTags(dto.title).trim(),
          subtitle: dto.subtitle ?? null,
          summary: dto.summary ?? null,
          coverUrl: dto.coverUrl ?? null,
          body,
          bodyFormat,
          author: dto.author ?? user.nickname ?? user.username,
          source: dto.source ?? null,
          keywords: dto.keywords ?? null,
          seoTitle: dto.seoTitle ?? null,
          seoKeywords: dto.seoKeywords ?? null,
          seoDescription: dto.seoDescription ?? null,
          urlAlias: dto.urlAlias ?? null,
          originalFlag: dto.originalFlag ?? true,
          weight: dto.weight ?? 0,
          topFlag: dto.topFlag ?? false,
          recommendFlag: dto.recommendFlag ?? false,
          status: CONTENT_STATUS.DRAFT,
          publishMode: dto.publishMode ?? 'MANUAL',
          scheduledAt: this.parseDate(dto.scheduledAt),
          extFields: stringifyJson(extFields),
          createdBy: user.id,
        },
      });
      await this.versionService.createSnapshot(tx, content, user.id);
      await this.syncTags(tx, content.id, dto.tagIds);
      await this.syncClassifications(tx, content.id, dto.classificationIds);
      return content;
    });

    await this.mediaService.syncReferences(created.id, body);
    return this.detail(created.id, user);
  }

  /**
   * 更新内容：事务内写新版本并裁剪。
   * @param id 内容 id
   * @param dto 更新数据
   * @param user 当前用户
   */
  async update(id: string, dto: UpdateContentDto, user: AuthUser) {
    const existing = await this.findAccessible(id, user);
    if (existing.status === CONTENT_STATUS.AUDITING) {
      throw new BadRequestException('内容审核中，暂不可编辑');
    }
    if (dto.categoryId && dto.categoryId !== existing.categoryId) {
      const category = await this.prisma.category.findUnique({ where: { id: dto.categoryId } });
      if (!category) throw new NotFoundException('目标栏目不存在');
    }
    const modelId = dto.modelId ?? existing.modelId;
    if (dto.extFields) {
      await this.modelService.validateExtFields(modelId, dto.extFields);
    }
    const bodyFormat = dto.bodyFormat ?? existing.bodyFormat;
    let body = existing.body;
    if (dto.body !== undefined) {
      body = bodyFormat === BODY_FORMAT.HTML ? sanitizeRichText(dto.body) : dto.body;
    }

    await this.prisma.$transaction(async (tx) => {
      const content = await tx.content.update({
        where: { id },
        data: {
          categoryId: dto.categoryId,
          modelId: dto.modelId,
          title: dto.title === undefined ? undefined : stripTags(dto.title).trim(),
          subtitle: dto.subtitle,
          summary: dto.summary,
          coverUrl: dto.coverUrl,
          body: dto.body === undefined ? undefined : body,
          bodyFormat: dto.bodyFormat,
          author: dto.author,
          source: dto.source,
          keywords: dto.keywords,
          seoTitle: dto.seoTitle,
          seoKeywords: dto.seoKeywords,
          seoDescription: dto.seoDescription,
          urlAlias: dto.urlAlias,
          originalFlag: dto.originalFlag,
          weight: dto.weight,
          topFlag: dto.topFlag,
          recommendFlag: dto.recommendFlag,
          publishMode: dto.publishMode,
          scheduledAt: dto.scheduledAt === undefined ? undefined : this.parseDate(dto.scheduledAt),
          extFields: dto.extFields === undefined ? undefined : stringifyJson(dto.extFields),
          updatedBy: user.id,
        },
      });
      await this.versionService.createSnapshot(tx, content, user.id);
      if (dto.tagIds) await this.syncTags(tx, id, dto.tagIds);
      if (dto.classificationIds) await this.syncClassifications(tx, id, dto.classificationIds);
    });

    if (dto.body !== undefined) {
      await this.mediaService.syncReferences(id, body);
    }
    return this.detail(id, user);
  }

  /**
   * 自动保存：仅更新标题/摘要/正文，不写版本、不改状态。
   * @param id 内容 id
   * @param dto 自动保存数据
   * @param user 当前用户
   */
  async autosave(id: string, dto: AutosaveContentDto, user: AuthUser) {
    const existing = await this.findAccessible(id, user);
    if (existing.status === CONTENT_STATUS.AUDITING) {
      throw new BadRequestException('内容审核中，暂不可编辑');
    }
    const body =
      dto.body === undefined
        ? undefined
        : existing.bodyFormat === BODY_FORMAT.HTML
          ? sanitizeRichText(dto.body)
          : dto.body;
    await this.prisma.content.update({
      where: { id },
      data: {
        title: dto.title === undefined ? undefined : stripTags(dto.title).trim(),
        summary: dto.summary,
        body,
        updatedBy: user.id,
      },
    });
    return { success: true, savedAt: new Date().toISOString() };
  }

  /**
   * 复制内容为草稿。
   * @param id 源内容 id
   * @param user 当前用户
   */
  async copy(id: string, user: AuthUser) {
    const source = await this.findAccessible(id, user);
    const created = await this.prisma.$transaction(async (tx) => {
      const content = await tx.content.create({
        data: {
          siteId: source.siteId,
          categoryId: source.categoryId,
          modelId: source.modelId,
          title: `${source.title}-副本`,
          subtitle: source.subtitle,
          summary: source.summary,
          coverUrl: source.coverUrl,
          body: source.body,
          bodyFormat: source.bodyFormat,
          author: source.author,
          source: source.source,
          keywords: source.keywords,
          seoTitle: source.seoTitle,
          seoKeywords: source.seoKeywords,
          seoDescription: source.seoDescription,
          originalFlag: source.originalFlag,
          weight: source.weight,
          status: CONTENT_STATUS.DRAFT,
          extFields: source.extFields,
          createdBy: user.id,
        },
      });
      await this.versionService.createSnapshot(tx, content, user.id);
      await this.syncTags(tx, content.id, source.tags.map((item) => item.tagId));
      await this.syncClassifications(tx, content.id, source.classifications.map((item) => item.classificationId));
      return content;
    });
    return this.detail(created.id, user);
  }

  /**
   * 软删除内容。
   * @param id 内容 id
   * @param user 当前用户
   */
  async remove(id: string, user: AuthUser) {
    const existing = await this.findAccessible(id, user);
    if (existing.status === CONTENT_STATUS.AUDITING) {
      throw new BadRequestException('内容审核中，不可删除');
    }
    await this.prisma.content.update({ where: { id }, data: { deletedAt: new Date(), updatedBy: user.id } });
    return { success: true };
  }

  /**
   * 批量操作：逐条执行并汇总成功/失败明细。
   * @param dto 批量参数
   * @param user 当前用户
   */
  async batch(dto: BatchContentDto, user: AuthUser): Promise<BatchResult> {
    const ids = [...new Set(dto.ids)].slice(0, 100);
    if (!ids.length) throw new BadRequestException('请选择要操作的内容');
    const success: string[] = [];
    const failed: Array<{ id: string; reason: string }> = [];
    for (const id of ids) {
      try {
        if (dto.action === 'DELETE') {
          await this.remove(id, user);
        } else if (dto.action === 'SUBMIT') {
          await this.auditService.submit(id, user);
        } else if (dto.action === 'OFFLINE') {
          await this.publishService.offlineContent(id, user.id);
        } else if (dto.action === 'ARCHIVE') {
          const content = await this.findAccessible(id, user);
          assertTransit(content.status, CONTENT_STATUS.ARCHIVED);
          await this.prisma.content.update({ where: { id }, data: { status: CONTENT_STATUS.ARCHIVED, updatedBy: user.id } });
        } else {
          throw new BadRequestException('不支持的批量操作');
        }
        success.push(id);
      } catch (error) {
        failed.push({ id, reason: (error as Error).message });
      }
    }
    return { success, failed };
  }

  /**
   * 预览数据（供前端 iframe srcdoc 渲染）。
   * @param id 内容 id
   * @param device pc/mobile
   * @param user 当前用户
   */
  async preview(id: string, device: string, user: AuthUser) {
    const content = await this.findAccessible(id, user);
    return {
      id: content.id,
      title: content.title,
      subtitle: content.subtitle,
      summary: content.summary,
      coverUrl: content.coverUrl,
      body: content.body ?? '',
      bodyFormat: content.bodyFormat,
      device: device === 'mobile' ? 'mobile' : 'pc',
      seo: {
        title: content.seoTitle ?? content.title,
        keywords: content.seoKeywords,
        description: content.seoDescription ?? content.summary,
      },
      publishedAt: content.publishedAt,
    };
  }

  /**
   * 敏感词检查（供编辑器实时提示）。
   * @param text 待检查文本
   */
  checkSensitive(text: string) {
    return this.sensitiveWordService.check(text);
  }

  /**
   * 导入模板生成。
   * @param modelId 模型 id
   */
  buildImportTemplate(modelId: string) {
    return this.importExportService.buildTemplate(modelId);
  }

  /**
   * Excel 导入：逐行校验并创建草稿，错误行汇总返回。
   * @param buffer 文件内容
   * @param modelId 模型 id
   * @param categoryId 目标栏目
   * @param user 当前用户
   */
  async importExcel(buffer: Buffer, modelId: string, categoryId: string, user: AuthUser) {
    const { items, errors } = await this.importExportService.parseImportFile(buffer, modelId, categoryId);
    let successCount = 0;
    const failures = [...errors];
    for (let index = 0; index < items.length; index += 1) {
      try {
        await this.create(items[index], user);
        successCount += 1;
      } catch (error) {
        failures.push({ row: index + 2, message: (error as Error).message });
      }
    }
    return { successCount, failedCount: failures.length, errors: failures };
  }

  /**
   * Word 导入：转 HTML 后创建草稿。
   * @param buffer 文件内容
   * @param filename 文件名
   * @param categoryId 目标栏目
   * @param user 当前用户
   */
  async importWord(buffer: Buffer, filename: string, categoryId: string, user: AuthUser) {
    const parsed = await this.importExportService.parseWord(buffer, filename);
    const content = await this.create(
      { title: parsed.title, body: parsed.body, categoryId, bodyFormat: BODY_FORMAT.HTML },
      user,
    );
    return { id: content.id, title: content.title };
  }

  /**
   * 查询导出数据（最多 5000 条）。
   * @param query 查询条件
   * @param user 当前用户
   */
  async findForExport(query: QueryContentDto, user: AuthUser) {
    const baseWhere: Record<string, unknown> = { deletedAt: null };
    if (query.keyword) baseWhere.title = { contains: query.keyword };
    if (query.siteId) baseWhere.siteId = query.siteId;
    if (query.categoryId) baseWhere.categoryId = query.categoryId;
    if (query.status) {
      const statuses = query.status.split(',').filter(Boolean);
      baseWhere.status = statuses.length > 1 ? { in: statuses } : statuses[0];
    }
    const scopeWhere = await this.dataScope.buildWhere(user, {});
    const where = this.dataScope.mergeWhere(baseWhere, scopeWhere);
    const rows = await this.prisma.content.findMany({
      where,
      include: { category: { select: { name: true } }, model: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
      take: 5000,
    });
    return rows.map((row) => ({ ...row, extFields: JSON.stringify(parseJson(row.extFields, {})) }));
  }

  /**
   * 导出内容为 Excel。
   * @param query 查询条件
   * @param user 当前用户
   */
  async exportExcel(query: QueryContentDto, user: AuthUser): Promise<Buffer> {
    const rows = await this.findForExport(query, user);
    return this.importExportService.buildExport(rows);
  }

  /**
   * 查询内容并校验数据权限。
   * @param id 内容 id
   * @param user 当前用户
   */
  private async findAccessible(id: string, user: AuthUser): Promise<Prisma.ContentGetPayload<{
    include: {
      category: true;
      model: true;
      tags: { include: { tag: true } };
      classifications: { include: { classification: true } };
      _count: { select: { versions: true } };
    };
  }>> {
    const scope = await this.dataScope.buildWhere(user, {});
    const content = await this.prisma.content.findFirst({
      where: { AND: [{ id, deletedAt: null }, scope] },
      include: {
        category: true,
        model: true,
        tags: { include: { tag: true } },
        classifications: { include: { classification: true } },
        _count: { select: { versions: true } },
      },
    });
    if (!content) throw new NotFoundException('内容不存在或无权访问');
    return content;
  }

  /**
   * 统一内容输出结构：解析 JSON、摊平标签/分类。
   * @param row 原始内容
   */
  private mapContent(row: Record<string, any>): Record<string, any> {
    return {
      ...row,
      extFields: parseJson<Record<string, unknown>>(row.extFields, {}),
      tags: (row.tags ?? []).map((item: any) => item.tag),
      tagIds: (row.tags ?? []).map((item: any) => item.tagId),
      classifications: (row.classifications ?? []).map((item: any) => item.classification),
      classificationIds: (row.classifications ?? []).map((item: any) => item.classificationId),
      versionCount: row._count?.versions ?? 0,
    };
  }

  /**
   * 事务内重建内容标签关联。
   * @param tx 事务客户端
   * @param contentId 内容 id
   * @param tagIds 标签 id 列表
   */
  private async syncTags(tx: Prisma.TransactionClient, contentId: string, tagIds?: string[]): Promise<void> {
    if (!tagIds) return;
    await tx.contentTag.deleteMany({ where: { contentId } });
    const unique = [...new Set(tagIds)];
    if (unique.length) {
      await tx.contentTag.createMany({ data: unique.map((tagId) => ({ contentId, tagId })) });
    }
  }

  /**
   * 事务内重建内容分类关联。
   * @param tx 事务客户端
   * @param contentId 内容 id
   * @param classificationIds 分类 id 列表
   */
  private async syncClassifications(
    tx: Prisma.TransactionClient,
    contentId: string,
    classificationIds?: string[],
  ): Promise<void> {
    if (!classificationIds) return;
    await tx.contentClassification.deleteMany({ where: { contentId } });
    const unique = [...new Set(classificationIds)];
    if (unique.length) {
      await tx.contentClassification.createMany({
        data: unique.map((classificationId) => ({ contentId, classificationId })),
      });
    }
  }

  /**
   * 解析可选日期字符串。
   * @param value ISO 字符串
   */
  private parseDate(value?: string): Date | null {
    if (!value) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }
}
