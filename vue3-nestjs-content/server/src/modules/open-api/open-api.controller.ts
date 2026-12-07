import { Body, Controller, Get, Post, Query, Req, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { memoryStorage } from 'multer';
import { Request } from 'express';
import { OpenApiService } from './open-api.service';
import { OpenApiGuard } from './open-api.guard';
import { MediaService } from '../media/media.service';
import { Public } from '../../common/decorators';
import { AuthUser } from '../../common/types';

/** 开放 API 接口：X-App-Key / X-Timestamp / X-Sign(HMAC-SHA256(appKey+'\n'+timestamp)) */
@ApiTags('开放 API')
@ApiHeader({ name: 'X-App-Key', required: true })
@ApiHeader({ name: 'X-Timestamp', required: true })
@ApiHeader({ name: 'X-Sign', required: true })
@Controller('open')
@Public()
@UseGuards(OpenApiGuard)
export class OpenApiController {
  constructor(
    private readonly openApiService: OpenApiService,
    private readonly mediaService: MediaService,
  ) {}

  /** 查询已发布内容 */
  @Get('contents')
  @ApiOperation({ summary: '开放内容查询（仅已发布）' })
  contents(@Query() query: Record<string, unknown>) {
    return this.openApiService.listContents(query);
  }

  /** 第三方发布回调 */
  @Post('publish-callback')
  @ApiOperation({ summary: '第三方发布回调' })
  callback(@Body() body: { contentId: string; channel: string; status?: string; message?: string }) {
    return this.openApiService.handlePublishCallback(body);
  }

  /** 增量同步 */
  @Post('sync')
  @ApiOperation({ summary: '内容增量同步' })
  sync(@Body() body: { since?: string }) {
    return this.openApiService.sync(body?.since);
  }

  /** 文件上传 */
  @Post('upload')
  @ApiOperation({ summary: '开放文件上传' })
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } }))
  upload(@UploadedFile() file: Express.Multer.File, @Req() req: Request & { openApiApp?: { appKey: string; name: string } }) {
    const pseudoUser = {
      id: `openapi:${req.openApiApp?.appKey ?? 'unknown'}`,
      username: req.openApiApp?.name ?? 'openapi',
    } as AuthUser;
    return this.mediaService.upload(file, pseudoUser);
  }
}
