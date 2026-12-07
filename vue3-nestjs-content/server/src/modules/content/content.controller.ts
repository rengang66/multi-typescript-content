import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { memoryStorage } from 'multer';
import { Response } from 'express';
import { ContentService } from './content.service';
import { AuditService } from '../audit/audit.service';
import {
  AutosaveContentDto,
  BatchContentDto,
  CheckSensitiveDto,
  CreateContentDto,
  QueryContentDto,
  UpdateContentDto,
} from './dto/content.dto';
import { CurrentUser, Log, Perm } from '../../common/decorators';
import { AuthUser } from '../../common/types';

/** 内容接口 */
@ApiTags('内容管理')
@Controller('contents')
export class ContentController {
  constructor(
    private readonly contentService: ContentService,
    private readonly auditService: AuditService,
  ) {}

  /** 分页查询内容 */
  @Get()
  @Perm('content:view')
  @ApiOperation({ summary: '内容列表' })
  list(@Query() query: QueryContentDto, @CurrentUser() user: AuthUser) {
    return this.contentService.list(query, user);
  }

  /** 新建内容 */
  @Post()
  @Perm('content:create')
  @Log('content.create', 'content')
  @ApiOperation({ summary: '新建内容' })
  create(@Body() dto: CreateContentDto, @CurrentUser() user: AuthUser) {
    return this.contentService.create(dto, user);
  }

  /** 批量操作 */
  @Post('batch')
  @Perm('content:update')
  @Log('content.batch', 'content')
  @ApiOperation({ summary: '批量操作（删除/提交/归档/下线）' })
  batch(@Body() dto: BatchContentDto, @CurrentUser() user: AuthUser) {
    return this.contentService.batch(dto, user);
  }

  /** 敏感词检查 */
  @Post('check-sensitive')
  @Perm('content:preview')
  @ApiOperation({ summary: '检查文本敏感词' })
  checkSensitive(@Body() dto: CheckSensitiveDto) {
    return this.contentService.checkSensitive(dto.text);
  }

  /** 下载导入模板 */
  @Get('import-template')
  @Perm('content:import')
  @ApiOperation({ summary: '下载内容导入模板' })
  async importTemplate(@Query('modelId') modelId: string, @Res() res: Response) {
    const buffer = await this.contentService.buildImportTemplate(modelId);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="content-template-${Date.now()}.xlsx"`);
    res.send(buffer);
  }

  /** Excel 导入 */
  @Post('import')
  @Perm('content:import')
  @Log('content.import', 'content')
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } }))
  @ApiOperation({ summary: 'Excel 批量导入内容' })
  import(
    @UploadedFile() file: Express.Multer.File,
    @Body('modelId') modelId: string,
    @Body('categoryId') categoryId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.contentService.importExcel(file.buffer, modelId, categoryId, user);
  }

  /** Word 导入 */
  @Post('import-word')
  @Perm('content:import')
  @Log('content.importWord', 'content')
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } }))
  @ApiOperation({ summary: 'Word 文档导入为内容' })
  importWord(
    @UploadedFile() file: Express.Multer.File,
    @Body('categoryId') categoryId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.contentService.importWord(file.buffer, file.originalname, categoryId, user);
  }

  /** 导出内容 */
  @Get('export')
  @Perm('content:export')
  @ApiOperation({ summary: '导出内容为 Excel' })
  async export(@Query() query: QueryContentDto, @CurrentUser() user: AuthUser, @Res() res: Response) {
    const buffer = await this.contentService.exportExcel(query, user);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="contents-${Date.now()}.xlsx"`);
    res.send(buffer);
  }

  /** 内容详情 */
  @Get(':id')
  @Perm('content:view')
  @ApiOperation({ summary: '内容详情' })
  detail(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.contentService.detail(id, user);
  }

  /** 更新内容 */
  @Put(':id')
  @Perm('content:update')
  @Log('content.update', 'content')
  @ApiOperation({ summary: '更新内容' })
  update(@Param('id') id: string, @Body() dto: UpdateContentDto, @CurrentUser() user: AuthUser) {
    return this.contentService.update(id, dto, user);
  }

  /** 删除内容 */
  @Delete(':id')
  @Perm('content:delete')
  @Log('content.delete', 'content')
  @ApiOperation({ summary: '删除内容' })
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.contentService.remove(id, user);
  }

  /** 复制内容 */
  @Post(':id/copy')
  @Perm('content:create')
  @Log('content.copy', 'content')
  @ApiOperation({ summary: '复制内容为草稿' })
  copy(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.contentService.copy(id, user);
  }

  /** 自动保存 */
  @Put(':id/autosave')
  @Perm('content:update')
  @ApiOperation({ summary: '草稿自动保存（不写版本）' })
  autosave(@Param('id') id: string, @Body() dto: AutosaveContentDto, @CurrentUser() user: AuthUser) {
    return this.contentService.autosave(id, dto, user);
  }

  /** 提交审核 */
  @Post(':id/submit')
  @Perm('content:submit')
  @Log('content.submit', 'content')
  @ApiOperation({ summary: '提交审核' })
  submit(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.auditService.submit(id, user);
  }

  /** 内容预览 */
  @Get(':id/preview')
  @Perm('content:preview')
  @ApiOperation({ summary: '内容预览数据' })
  preview(@Param('id') id: string, @Query('device') device: string, @CurrentUser() user: AuthUser) {
    return this.contentService.preview(id, device, user);
  }
}
