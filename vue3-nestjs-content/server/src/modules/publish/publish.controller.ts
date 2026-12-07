import { Body, Controller, Get, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PublishService } from './publish.service';
import { PublishDto, QueryPublishRecordDto, UpdateChannelDto } from './dto/publish.dto';
import { CurrentUser, Log, Perm } from '../../common/decorators';

/** 发布管理接口 */
@ApiTags('发布管理')
@Controller()
export class PublishController {
  constructor(private readonly publishService: PublishService) {}

  /** 发布内容 */
  @Post('publishes')
  @Perm('publish:execute')
  @Log('publish.execute', 'content')
  @ApiOperation({ summary: '发布内容（即时或定时）' })
  publish(@Body() dto: PublishDto, @CurrentUser('id') operatorId: string) {
    return this.publishService.publish(dto, operatorId);
  }

  /** 下线内容 */
  @Post('publishes/:contentId/offline')
  @Perm('publish:offline')
  @Log('publish.offline', 'content')
  @ApiOperation({ summary: '下线内容' })
  offline(@Param('contentId') contentId: string, @CurrentUser('id') operatorId: string) {
    return this.publishService.offlineContent(contentId, operatorId);
  }

  /** 发布记录列表 */
  @Get('publish-records')
  @Perm('publish:view')
  @ApiOperation({ summary: '发布记录列表' })
  records(@Query() query: QueryPublishRecordDto) {
    return this.publishService.listRecords(query);
  }

  /** 重试失败记录 */
  @Post('publish-records/:id/retry')
  @Perm('publish:retry')
  @Log('publish.retry', 'publish-record')
  @ApiOperation({ summary: '重试发布失败记录' })
  retry(@Param('id') id: string, @CurrentUser('id') operatorId: string) {
    return this.publishService.retryRecord(id, operatorId);
  }

  /** 渠道配置列表 */
  @Get('channels')
  @Perm('publish:view')
  @ApiOperation({ summary: '渠道配置列表' })
  channels() {
    return this.publishService.listChannels();
  }

  /** 更新渠道配置 */
  @Put('channels/:code')
  @Perm('channel:manage')
  @Log('channel.update', 'channel')
  @ApiOperation({ summary: '更新渠道启停与配置' })
  updateChannel(@Param('code') code: string, @Body() dto: UpdateChannelDto) {
    return this.publishService.updateChannel(code, dto);
  }
}
