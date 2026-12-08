import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  UploadedFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { z } from 'zod';
import {
  OperationLog,
  PERMISSIONS,
  RequirePermissions,
  pageQuerySchema,
  zodPipe,
} from '../../common/src';
import { MediaService } from './media.service';

const mediaListQuerySchema = pageQuerySchema.extend({
  type: z.string().optional(),
  folderId: z.string().optional(),
});

const initChunkSchema = z.object({
  fileName: z.string().min(1),
  size: z.coerce.number().int().min(1),
  totalChunks: z.coerce.number().int().min(1),
  mimeType: z.string().optional(),
  folderId: z.string().optional(),
});

const completeChunkSchema = z.object({
  uploadId: z.string().min(1),
  folderId: z.string().optional(),
});

const cropSchema = z.object({
  width: z.coerce.number().int().min(1),
  height: z.coerce.number().int().min(1),
  left: z.coerce.number().int().min(0).optional(),
  top: z.coerce.number().int().min(0).optional(),
});

const referencesSchema = z.object({
  refType: z.string().min(1),
  refId: z.string().min(1),
  mediaIds: z.array(z.string()),
});

const folderCreateSchema = z.object({ name: z.string().min(1), parentId: z.string().optional() });

/**
 * 媒体接口：直传、分片、裁剪、引用同步与文件夹。
 */
@Controller('media')
export class MediaController {
  constructor(private readonly media: MediaService) {}

  /**
   * 媒体分页列表。
   * @param query 过滤条件
   */
  @Get()
  @RequirePermissions(PERMISSIONS.mediaView)
  async list(@Query(zodPipe(mediaListQuerySchema)) query: z.infer<typeof mediaListQuerySchema>) {
    return this.media.list(query);
  }

  /**
   * 小文件直传。
   * @param file 文件
   * @param body 文件夹
   */
  @Post('upload')
  @RequirePermissions(PERMISSIONS.mediaUpload)
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 100 * 1024 * 1024 } }))
  @OperationLog('media:media:upload', 'Media')
  async upload(@UploadedFile() file: Express.Multer.File, @Body() body: { folderId?: string }) {
    return this.media.upload(
      { buffer: file.buffer, originalname: file.originalname, mimetype: file.mimetype, size: file.size },
      body?.folderId,
    );
  }

  /**
   * 初始化分片上传。
   * @param body 会话信息
   */
  @Post('upload/init')
  @RequirePermissions(PERMISSIONS.mediaUpload)
  async initChunk(@Body(zodPipe(initChunkSchema)) body: z.infer<typeof initChunkSchema>) {
    return this.media.initChunk(body);
  }

  /**
   * 上传分片。
   * @param body 分片元信息
   * @param file 分片内容
   */
  @Post('upload/chunk')
  @RequirePermissions(PERMISSIONS.mediaUpload)
  @UseInterceptors(FilesInterceptor('chunk', 1, { storage: memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } }))
  async uploadChunk(
    @Body() body: { uploadId: string; index: string },
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    return this.media.saveChunk(body.uploadId, Number(body.index), files[0].buffer);
  }

  /**
   * 合并分片。
   * @param body 会话 id 与文件夹
   */
  @Post('upload/complete')
  @RequirePermissions(PERMISSIONS.mediaUpload)
  async completeChunk(@Body(zodPipe(completeChunkSchema)) body: z.infer<typeof completeChunkSchema>) {
    return this.media.completeChunk(body.uploadId, body.folderId);
  }

  /** 文件夹树 */
  @Get('folders')
  @RequirePermissions(PERMISSIONS.mediaView)
  async folders() {
    return this.media.folderTree();
  }

  /**
   * 创建文件夹。
   * @param body 文件夹信息
   */
  @Post('folders')
  @RequirePermissions(PERMISSIONS.folderManage)
  async createFolder(@Body(zodPipe(folderCreateSchema)) body: z.infer<typeof folderCreateSchema>) {
    return this.media.createFolder(body);
  }

  /**
   * 同步媒体引用。
   * @param body 引用信息
   */
  @Put('references')
  @RequirePermissions(PERMISSIONS.mediaUpload)
  async syncReferences(@Body(zodPipe(referencesSchema)) body: z.infer<typeof referencesSchema>) {
    return this.media.syncReferences(body.refType, body.refId, body.mediaIds);
  }

  /**
   * 裁剪图片。
   * @param id 媒体 id
   * @param body 裁剪参数
   */
  @Post(':id/crop')
  @RequirePermissions(PERMISSIONS.mediaUpload)
  async crop(@Param('id') id: string, @Body(zodPipe(cropSchema)) body: z.infer<typeof cropSchema>) {
    return this.media.crop(id, body);
  }

  /**
   * 媒体详情。
   * @param id 媒体 id
   */
  @Get(':id')
  @RequirePermissions(PERMISSIONS.mediaView)
  async detail(@Param('id') id: string) {
    return this.media.detail(id);
  }

  /**
   * 删除媒体（被引用时 409）。
   * @param id 媒体 id
   */
  @Delete(':id')
  @RequirePermissions(PERMISSIONS.mediaDelete)
  @OperationLog('media:media:delete', 'Media')
  async remove(@Param('id') id: string) {
    return this.media.remove(id);
  }
}
