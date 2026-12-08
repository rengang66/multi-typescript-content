import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { OperationLog, PERMISSIONS, RequirePermissions, zodPipe } from '../../common/src';
import {
  categoryCreateSchema,
  categoryListQuerySchema,
  categoryMoveSchema,
  categoryUpdateSchema,
  offlineSchema,
  publishRecordQuerySchema,
  publishRequestSchema,
  recommendItemsSchema,
  recommendSlotCreateSchema,
  siteCreateSchema,
  siteUpdateSchema,
} from './publish.dto';
import { PublishService } from './publish.service';
import { RecommendService } from './recommend.service';
import { SiteService } from './site.service';

/**
 * 站点与栏目接口。
 */
@Controller()
export class SiteController {
  constructor(private readonly sites: SiteService) {}

  /** 站点列表 */
  @Get('sites')
  @RequirePermissions(PERMISSIONS.siteView)
  async listSites() {
    return this.sites.listSites();
  }

  /**
   * 创建站点。
   * @param body 站点信息
   */
  @Post('sites')
  @RequirePermissions(PERMISSIONS.siteManage)
  @OperationLog('publish:site:create', 'Site')
  async createSite(@Body(zodPipe(siteCreateSchema)) body: z.infer<typeof siteCreateSchema>) {
    return this.sites.createSite(body);
  }

  /**
   * 更新站点。
   * @param id 站点 id
   * @param body 更新内容
   */
  @Put('sites/:id')
  @RequirePermissions(PERMISSIONS.siteManage)
  @OperationLog('publish:site:update', 'Site')
  async updateSite(@Param('id') id: string, @Body(zodPipe(siteUpdateSchema)) body: z.infer<typeof siteUpdateSchema>) {
    return this.sites.updateSite(id, body);
  }

  /**
   * 删除站点。
   * @param id 站点 id
   */
  @Delete('sites/:id')
  @RequirePermissions(PERMISSIONS.siteManage)
  @OperationLog('publish:site:delete', 'Site')
  async removeSite(@Param('id') id: string) {
    return this.sites.removeSite(id);
  }

  /**
   * 栏目列表/树。
   * @param query 站点与树形开关
   */
  @Get('categories')
  @RequirePermissions(PERMISSIONS.categoryView)
  async listCategories(@Query(zodPipe(categoryListQuerySchema)) query: z.infer<typeof categoryListQuerySchema>) {
    return this.sites.listCategories(query.siteId, query.tree ?? false);
  }

  /**
   * 创建栏目。
   * @param body 栏目信息
   */
  @Post('categories')
  @RequirePermissions(PERMISSIONS.categoryManage)
  @OperationLog('publish:category:create', 'Category')
  async createCategory(@Body(zodPipe(categoryCreateSchema)) body: z.infer<typeof categoryCreateSchema>) {
    return this.sites.createCategory(body);
  }

  /**
   * 更新栏目。
   * @param id 栏目 id
   * @param body 更新内容
   */
  @Put('categories/:id')
  @RequirePermissions(PERMISSIONS.categoryManage)
  @OperationLog('publish:category:update', 'Category')
  async updateCategory(
    @Param('id') id: string,
    @Body(zodPipe(categoryUpdateSchema)) body: z.infer<typeof categoryUpdateSchema>,
  ) {
    return this.sites.updateCategory(id, body);
  }

  /**
   * 删除栏目。
   * @param id 栏目 id
   */
  @Delete('categories/:id')
  @RequirePermissions(PERMISSIONS.categoryManage)
  @OperationLog('publish:category:delete', 'Category')
  async removeCategory(@Param('id') id: string) {
    return this.sites.removeCategory(id);
  }

  /**
   * 移动栏目。
   * @param id 栏目 id
   * @param body 新父栏目与排序
   */
  @Post('categories/:id/move')
  @RequirePermissions(PERMISSIONS.categoryManage)
  @OperationLog('publish:category:move', 'Category')
  async moveCategory(@Param('id') id: string, @Body(zodPipe(categoryMoveSchema)) body: z.infer<typeof categoryMoveSchema>) {
    return this.sites.moveCategory(id, body.parentId ?? null, body.sort);
  }
}

/**
 * 发布接口。
 */
@Controller('publish')
export class PublishController {
  constructor(private readonly publish: PublishService) {}

  /**
   * 手动发布。
   * @param body 发布请求
   */
  @Post()
  @RequirePermissions(PERMISSIONS.contentPublish)
  @OperationLog('publish:record:create', 'PublishRecord')
  async create(@Body(zodPipe(publishRequestSchema)) body: z.infer<typeof publishRequestSchema>) {
    return this.publish.requestPublish(body);
  }

  /**
   * 下线内容。
   * @param contentId 内容 id
   * @param body 定时下线
   */
  @Post(':contentId/offline')
  @RequirePermissions(PERMISSIONS.publishOffline)
  @OperationLog('publish:record:offline', 'Content')
  async offline(
    @Param('contentId') contentId: string,
    @Body(zodPipe(offlineSchema)) body: z.infer<typeof offlineSchema>,
  ) {
    return this.publish.offline(contentId, body.offlineAt);
  }

  /**
   * 重试单条发布记录。
   * @param id 记录 id
   */
  @Post(':id/retry')
  @RequirePermissions(PERMISSIONS.publishRetry)
  @OperationLog('publish:record:retry', 'PublishRecord')
  async retry(@Param('id') id: string) {
    return this.publish.retryRecord(id);
  }

  /**
   * 发布记录列表。
   * @param query 过滤条件
   */
  @Get('records')
  @RequirePermissions(PERMISSIONS.publishView)
  async records(@Query(zodPipe(publishRecordQuerySchema)) query: z.infer<typeof publishRecordQuerySchema>) {
    return this.publish.listRecords(query);
  }
}

/**
 * 推荐位接口。
 */
@Controller('recommend-slots')
export class RecommendController {
  constructor(private readonly recommend: RecommendService) {}

  /**
   * 推荐位列表。
   * @param siteId 站点
   * @param active 仅生效中
   */
  @Get()
  @RequirePermissions(PERMISSIONS.recommendView)
  async list(@Query('siteId') siteId?: string, @Query('active') active?: string) {
    return this.recommend.listSlots(siteId, active === 'true');
  }

  /**
   * 创建推荐位。
   * @param body 推荐位信息
   */
  @Post()
  @RequirePermissions(PERMISSIONS.recommendManage)
  @OperationLog('publish:recommend:create', 'RecommendSlot')
  async create(@Body(zodPipe(recommendSlotCreateSchema)) body: z.infer<typeof recommendSlotCreateSchema>) {
    return this.recommend.createSlot(body);
  }

  /**
   * 删除推荐位。
   * @param id 推荐位 id
   */
  @Delete(':id')
  @RequirePermissions(PERMISSIONS.recommendManage)
  @OperationLog('publish:recommend:delete', 'RecommendSlot')
  async remove(@Param('id') id: string) {
    return this.recommend.removeSlot(id);
  }

  /**
   * 批量替换推荐条目。
   * @param id 推荐位 id
   * @param body 条目
   */
  @Put(':id/items')
  @RequirePermissions(PERMISSIONS.recommendManage)
  @OperationLog('publish:recommend:items', 'RecommendSlot')
  async replaceItems(@Param('id') id: string, @Body(zodPipe(recommendItemsSchema)) body: z.infer<typeof recommendItemsSchema>) {
    return this.recommend.replaceItems(id, body.items);
  }
}
