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
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { MediaService } from './media.service';
import { MergeChunksDto, QueryMediaDto, UpdateMediaDto, UploadChunkDto } from './dto/media.dto';
import { CurrentUser, Log, Perm } from '../../common/decorators';
import { AuthUser } from '../../common/types';

/** 媒体库接口 */
@ApiTags('媒体库')
@Controller('media')
export class MediaController {
  constructor(private readonly mediaService: MediaService) {}

  /** 上传单个文件（multipart/form-data，字段名 file） */
  @Post('upload')
  @Perm('media:upload')
  @Log('media.upload', 'media')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: '上传媒体文件' })
  @UseInterceptors(FileInterceptor('file'))
  upload(@UploadedFile() file: Express.Multer.File, @CurrentUser() user: AuthUser) {
    return this.mediaService.upload(file, user);
  }

  /** 上传分片 */
  @Post('chunk')
  @Perm('media:upload')
  @Log('media.chunk', 'media')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: '上传分片' })
  @UseInterceptors(FileInterceptor('file'))
  chunk(@UploadedFile() file: Express.Multer.File, @Body() dto: UploadChunkDto) {
    return this.mediaService.uploadChunk(file, dto.uploadId, dto.index);
  }

  /** 合并分片 */
  @Post('merge')
  @Perm('media:upload')
  @Log('media.merge', 'media')
  @ApiOperation({ summary: '合并分片' })
  merge(@Body() dto: MergeChunksDto, @CurrentUser() user: AuthUser) {
    return this.mediaService.mergeChunks(dto.uploadId, dto.filename, user);
  }

  /** 媒体列表 */
  @Get()
  @Perm('media:view')
  @ApiOperation({ summary: '媒体列表' })
  list(@Query() query: QueryMediaDto) {
    return this.mediaService.list(query);
  }

  /** 媒体统计 */
  @Get('stats')
  @Perm('media:view')
  @ApiOperation({ summary: '媒体统计（按类型与存储用量）' })
  stats() {
    return this.mediaService.stats();
  }

  /** 媒体引用列表 */
  @Get(':id/refs')
  @Perm('media:view')
  @ApiOperation({ summary: '媒体引用列表' })
  refs(@Param('id') id: string) {
    return this.mediaService.refs(id);
  }

  /** 更新媒体信息 */
  @Put(':id')
  @Perm('media:upload')
  @Log('media.update', 'media')
  @ApiOperation({ summary: '更新媒体信息' })
  update(@Param('id') id: string, @Body() dto: UpdateMediaDto) {
    return this.mediaService.update(id, dto);
  }

  /** 删除媒体 */
  @Delete(':id')
  @Perm('media:delete')
  @Log('media.delete', 'media')
  @ApiOperation({ summary: '删除媒体（有引用时拒绝）' })
  remove(@Param('id') id: string) {
    return this.mediaService.remove(id);
  }
}
