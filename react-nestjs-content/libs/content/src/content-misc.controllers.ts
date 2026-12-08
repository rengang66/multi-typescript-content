import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { OperationLog, PERMISSIONS, RequirePermissions, zodPipe } from '../../common/src';
import {
  classificationCreateSchema,
  modelCreateSchema,
  modelUpdateSchema,
  sensitiveWordCreateSchema,
  tagCreateSchema,
} from './content.dto';
import { ContentModelService } from './content-model.service';
import { SensitiveWordService } from './sensitive-word.service';
import { TaxonomyService } from './taxonomy.service';

/**
 * 内容模型接口。
 */
@Controller('content-models')
export class ContentModelController {
  constructor(private readonly models: ContentModelService) {}

  /** 模型列表 */
  @Get()
  @RequirePermissions(PERMISSIONS.contentView)
  async list() {
    return this.models.list();
  }

  /**
   * 创建模型。
   * @param body 模型定义
   */
  @Post()
  @RequirePermissions(PERMISSIONS.contentModelManage)
  @OperationLog('content:model:create', 'ContentModel')
  async create(@Body(zodPipe(modelCreateSchema)) body: z.infer<typeof modelCreateSchema>) {
    return this.models.create(body);
  }

  /**
   * 更新模型（字段变更默认做兼容性检查）。
   * @param id 模型 id
   * @param body 更新内容
   */
  @Put(':id')
  @RequirePermissions(PERMISSIONS.contentModelManage)
  @OperationLog('content:model:update', 'ContentModel')
  async update(@Param('id') id: string, @Body(zodPipe(modelUpdateSchema)) body: z.infer<typeof modelUpdateSchema>) {
    const { force, ...input } = body;
    return this.models.update(id, input, force ?? false);
  }

  /**
   * 删除模型。
   * @param id 模型 id
   */
  @Delete(':id')
  @RequirePermissions(PERMISSIONS.contentModelManage)
  @OperationLog('content:model:delete', 'ContentModel')
  async remove(@Param('id') id: string) {
    return this.models.remove(id);
  }
}

/**
 * 分类与标签接口。
 */
@Controller()
export class TaxonomyController {
  constructor(private readonly taxonomy: TaxonomyService) {}

  /** 分类树 */
  @Get('classifications')
  @RequirePermissions(PERMISSIONS.contentView)
  async classifications() {
    return this.taxonomy.classificationTree();
  }

  /**
   * 创建分类。
   * @param body 分类信息
   */
  @Post('classifications')
  @RequirePermissions(PERMISSIONS.taxonomyManage)
  @OperationLog('content:classification:create', 'Classification')
  async createClassification(
    @Body(zodPipe(classificationCreateSchema)) body: z.infer<typeof classificationCreateSchema>,
  ) {
    return this.taxonomy.createClassification(body);
  }

  /**
   * 标签列表。
   * @param keyword 关键字
   */
  @Get('tags')
  @RequirePermissions(PERMISSIONS.contentView)
  async tags(@Query('keyword') keyword?: string) {
    return this.taxonomy.listTags(keyword);
  }

  /**
   * 创建标签。
   * @param body 标签名
   */
  @Post('tags')
  @RequirePermissions(PERMISSIONS.taxonomyManage)
  @OperationLog('content:tag:create', 'Tag')
  async createTag(@Body(zodPipe(tagCreateSchema)) body: z.infer<typeof tagCreateSchema>) {
    return this.taxonomy.createTag(body.name);
  }

  /**
   * 删除标签。
   * @param id 标签 id
   */
  @Delete('tags/:id')
  @RequirePermissions(PERMISSIONS.taxonomyManage)
  @OperationLog('content:tag:delete', 'Tag')
  async removeTag(@Param('id') id: string) {
    return this.taxonomy.removeTag(id);
  }
}

/**
 * 敏感词库接口。
 */
@Controller('sensitive-words')
export class SensitiveWordController {
  constructor(private readonly words: SensitiveWordService) {}

  /** 词库列表 */
  @Get()
  @RequirePermissions(PERMISSIONS.sensitiveView)
  async list() {
    return this.words.list();
  }

  /**
   * 新增敏感词。
   * @param body 词条
   */
  @Post()
  @RequirePermissions(PERMISSIONS.sensitiveManage)
  @OperationLog('content:sensitive:create', 'SensitiveWord')
  async create(@Body(zodPipe(sensitiveWordCreateSchema)) body: z.infer<typeof sensitiveWordCreateSchema>) {
    return this.words.create(body);
  }

  /**
   * 删除敏感词。
   * @param id 敏感词 id
   */
  @Delete(':id')
  @RequirePermissions(PERMISSIONS.sensitiveManage)
  @OperationLog('content:sensitive:delete', 'SensitiveWord')
  async remove(@Param('id') id: string) {
    return this.words.remove(id);
  }
}

