import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CommentService } from './comment.service';
import {
  CreateCommentDto,
  HandleCommentReportDto,
  QueryCommentDto,
  QueryCommentReportDto,
  ReplyCommentDto,
  ReportCommentDto,
  UpdateCommentStatusDto,
} from './dto/comment.dto';
import { CurrentUser, Log, Perm, Public } from '../../common/decorators';

/** 评论管理接口 */
@ApiTags('评论管理')
@Controller('comments')
export class CommentController {
  constructor(private readonly commentService: CommentService) {}

  /** 公开提交评论 */
  @Post()
  @Public()
  @ApiOperation({ summary: '提交评论' })
  create(@Body() dto: CreateCommentDto, @CurrentUser('id') userId?: string) {
    return this.commentService.create(dto, userId);
  }

  /** 评论列表 */
  @Get()
  @Perm('comment:view')
  @ApiOperation({ summary: '评论列表' })
  list(@Query() query: QueryCommentDto) {
    return this.commentService.list(query);
  }

  /** 举报列表（先于带 :id 的路由声明，避免被通配匹配） */
  @Get('reports')
  @Perm('comment:view')
  @ApiOperation({ summary: '评论举报列表' })
  listReports(@Query() query: QueryCommentReportDto) {
    return this.commentService.listReports(query);
  }

  /** 处理举报 */
  @Put('reports/:id')
  @Perm('comment:manage')
  @Log('comment.report.handle', 'comment')
  @ApiOperation({ summary: '处理评论举报' })
  handleReport(@Param('id') id: string, @Body() dto: HandleCommentReportDto) {
    return this.commentService.handleReport(id, dto);
  }

  /** 公开举报评论 */
  @Post(':id/report')
  @Public()
  @ApiOperation({ summary: '举报评论' })
  report(@Param('id') id: string, @Body() dto: ReportCommentDto) {
    return this.commentService.report(id, dto.reason);
  }

  /** 管理员回复评论 */
  @Post(':id/reply')
  @Perm('comment:manage')
  @Log('comment.reply', 'comment')
  @ApiOperation({ summary: '回复评论' })
  reply(@Param('id') id: string, @Body() dto: ReplyCommentDto, @CurrentUser('id') userId: string) {
    return this.commentService.reply(id, dto, userId);
  }

  /** 更新评论状态 */
  @Put(':id')
  @Perm('comment:manage')
  @Log('comment.update', 'comment')
  @ApiOperation({ summary: '更新评论状态' })
  update(@Param('id') id: string, @Body() dto: UpdateCommentStatusDto) {
    return this.commentService.updateStatus(id, dto);
  }

  /** 删除评论（软删，状态置 REJECTED） */
  @Delete(':id')
  @Perm('comment:manage')
  @Log('comment.delete', 'comment')
  @ApiOperation({ summary: '删除评论' })
  remove(@Param('id') id: string) {
    return this.commentService.remove(id);
  }
}
