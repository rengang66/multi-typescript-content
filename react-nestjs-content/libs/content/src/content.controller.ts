import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { z } from 'zod';
import {
  CurrentUser,
  OperationLog,
  PERMISSIONS,
  RequirePermissions,
  zodPipe,
  type AuthUser,
} from '../../common/src';
import { AuditService } from './audit.service';
import {
  contentCreateSchema,
  contentDraftSchema,
  contentListQuerySchema,
  contentSearchQuerySchema,
  contentUpdateSchema,
  sensitiveCheckSchema,
  versionDiffQuerySchema,
} from './content.dto';
import { ContentService } from './content.service';
import { VersionService } from './version.service';

/**
 * 内容接口：CRUD、草稿、检索、状态流转与版本。
 */
@Controller('contents')
export class ContentController {
  constructor(
    private readonly contents: ContentService,
    private readonly versions: VersionService,
    private readonly audit: AuditService,
    private readonly events: EventEmitter2,
  ) {}

  /**
   * 内容分页列表。
   * @param query 过滤条件
   * @param user 当前用户
   */
  @Get()
  @RequirePermissions(PERMISSIONS.contentView)
  async list(
    @Query(zodPipe(contentListQuerySchema)) query: z.infer<typeof contentListQuerySchema>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.contents.list(query, user);
  }

  /**
   * FTS5 全文检索。
   * @param query 关键词与分页
   */
  @Get('search')
  @RequirePermissions(PERMISSIONS.contentView)
  async search(@Query(zodPipe(contentSearchQuerySchema)) query: z.infer<typeof contentSearchQuerySchema>) {
    return this.contents.search(query.q, query);
  }

  /**
   * 敏感词检测。
   * @param body 文本
   */
  @Post('check-sensitive')
  @RequirePermissions(PERMISSIONS.contentView)
  async checkSensitive(@Body(zodPipe(sensitiveCheckSchema)) body: z.infer<typeof sensitiveCheckSchema>) {
    return this.contents.checkSensitive(body.text);
  }

  /**
   * 内容详情。
   * @param id 内容 id
   * @param user 当前用户
   */
  @Get(':id')
  @RequirePermissions(PERMISSIONS.contentView)
  async detail(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.contents.detail(id, user);
  }

  /**
   * 创建内容。
   * @param body 内容
   * @param user 当前用户
   */
  @Post()
  @RequirePermissions(PERMISSIONS.contentCreate)
  @OperationLog('content:content:create', 'Content')
  async create(
    @Body(zodPipe(contentCreateSchema)) body: z.infer<typeof contentCreateSchema>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.contents.create(body, user);
  }

  /**
   * 更新内容。
   * @param id 内容 id
   * @param body 更新字段
   * @param user 当前用户
   */
  @Put(':id')
  @RequirePermissions(PERMISSIONS.contentUpdate)
  @OperationLog('content:content:update', 'Content')
  async update(
    @Param('id') id: string,
    @Body(zodPipe(contentUpdateSchema)) body: z.infer<typeof contentUpdateSchema>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.contents.update(id, body, user);
  }

  /**
   * 草稿保存（不升版本）。
   * @param id 内容 id
   * @param body 草稿字段
   * @param user 当前用户
   */
  @Put(':id/draft')
  @RequirePermissions(PERMISSIONS.contentUpdate)
  async saveDraft(
    @Param('id') id: string,
    @Body(zodPipe(contentDraftSchema)) body: z.infer<typeof contentDraftSchema>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.contents.saveDraft(id, body, user);
  }

  /**
   * 软删除内容。
   * @param id 内容 id
   * @param user 当前用户
   */
  @Delete(':id')
  @RequirePermissions(PERMISSIONS.contentDelete)
  @OperationLog('content:content:delete', 'Content')
  async remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.contents.remove(id, user);
  }

  /**
   * 提交审核（状态机 + 敏感词 + 版本）。
   * @param id 内容 id
   * @param user 当前用户
   */
  @Post(':id/submit')
  @RequirePermissions(PERMISSIONS.contentSubmit)
  @OperationLog('content:content:submit', 'Content')
  async submit(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.audit.submit(id, user);
  }

  /**
   * 请求发布：通过进程内事件交由 publish 模块处理（避免循环依赖）。
   * @param id 内容 id
   */
  @Post(':id/publish')
  @RequirePermissions(PERMISSIONS.contentPublish)
  @OperationLog('content:content:publish', 'Content')
  async publish(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    this.events.emit('content.publish.requested', { contentId: id, operatorId: user.id });
    return { queued: true };
  }

  /**
   * 版本列表。
   * @param id 内容 id
   */
  @Get(':id/versions')
  @RequirePermissions(PERMISSIONS.contentVersion)
  async listVersions(@Param('id') id: string) {
    return this.versions.list(id);
  }

  /**
   * 显式保存版本。
   * @param id 内容 id
   * @param user 当前用户
   */
  @Post(':id/versions')
  @RequirePermissions(PERMISSIONS.contentVersion)
  async saveVersion(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.versions.saveVersion(id, user.id);
  }

  /**
   * 版本差异。
   * @param id 内容 id
   * @param query from/to
   */
  @Get(':id/versions/diff')
  @RequirePermissions(PERMISSIONS.contentVersion)
  async diff(
    @Param('id') id: string,
    @Query(zodPipe(versionDiffQuerySchema)) query: z.infer<typeof versionDiffQuerySchema>,
  ) {
    return this.versions.diff(id, query.from, query.to);
  }

  /**
   * 版本回滚。
   * @param id 内容 id
   * @param v 目标版本
   * @param user 当前用户
   */
  @Post(':id/versions/:v/rollback')
  @RequirePermissions(PERMISSIONS.contentVersion)
  @OperationLog('content:version:rollback', 'Content')
  async rollback(@Param('id') id: string, @Param('v') v: string, @CurrentUser() user: AuthUser) {
    return this.versions.rollback(id, Number(v), user.id);
  }
}
