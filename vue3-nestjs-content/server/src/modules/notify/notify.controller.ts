import { Controller, Get, Param, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { NotifyService } from './notify.service';
import { QueryNotifyMessageDto } from './dto/notify.dto';
import { CurrentUser } from '../../common/decorators';

/** 站内消息接口：所有接口只操作当前登录用户自己的消息 */
@ApiTags('消息通知')
@Controller('notify/messages')
export class NotifyController {
  constructor(private readonly notifyService: NotifyService) {}

  /** 我的消息列表 */
  @Get()
  @ApiOperation({ summary: '站内消息列表' })
  list(@CurrentUser('id') userId: string, @Query() query: QueryNotifyMessageDto) {
    return this.notifyService.listMessages(userId, query.page, query.pageSize);
  }

  /** 未读消息数量 */
  @Get('unread-count')
  @ApiOperation({ summary: '未读消息数量' })
  unreadCount(@CurrentUser('id') userId: string) {
    return this.notifyService.unreadCount(userId);
  }

  /** 标记消息已读 */
  @Put(':id/read')
  @ApiOperation({ summary: '标记消息已读' })
  markRead(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.notifyService.markRead(userId, id);
  }
}
