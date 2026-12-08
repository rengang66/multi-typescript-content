import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import {
  CurrentUser,
  OperationLog,
  PERMISSIONS,
  RequirePermissions,
  pageQuerySchema,
  zodPipe,
  type AuthUser,
} from '../../common/src';
import { CommentService } from './comment.service';
import { NotificationService } from './notification.service';

const commentListQuerySchema = pageQuerySchema.extend({
  contentId: z.string().optional(),
  status: z.string().optional(),
});

const replySchema = z.object({ content: z.string().min(1).max(2000) });
const reportHandleSchema = z.object({ status: z.enum(['HANDLED', 'IGNORED']) });
const notificationQuerySchema = pageQuerySchema.extend({ unread: z.coerce.boolean().optional() });
const markReadSchema = z.object({ ids: z.array(z.string()).optional() });

/**
 * 评论与举报接口。
 */
@Controller()
export class CommentController {
  constructor(private readonly comments: CommentService) {}

  /**
   * 评论分页。
   * @param query 过滤条件
   */
  @Get('comments')
  @RequirePermissions(PERMISSIONS.commentView)
  async list(@Query(zodPipe(commentListQuerySchema)) query: z.infer<typeof commentListQuerySchema>) {
    return this.comments.list(query);
  }

  /**
   * 审核通过评论。
   * @param id 评论 id
   */
  @Post('comments/:id/approve')
  @RequirePermissions(PERMISSIONS.commentManage)
  @OperationLog('interaction:comment:approve', 'Comment')
  async approve(@Param('id') id: string) {
    return this.comments.approve(id);
  }

  /**
   * 屏蔽评论。
   * @param id 评论 id
   */
  @Post('comments/:id/block')
  @RequirePermissions(PERMISSIONS.commentManage)
  @OperationLog('interaction:comment:block', 'Comment')
  async block(@Param('id') id: string) {
    return this.comments.block(id);
  }

  /**
   * 回复评论。
   * @param id 父评论 id
   * @param body 回复内容
   * @param user 当前用户
   */
  @Post('comments/:id/reply')
  @RequirePermissions(PERMISSIONS.commentManage)
  @OperationLog('interaction:comment:reply', 'Comment')
  async reply(
    @Param('id') id: string,
    @Body(zodPipe(replySchema)) body: z.infer<typeof replySchema>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.comments.reply(id, { content: body.content, userId: user.id });
  }

  /**
   * 处理举报。
   * @param id 举报 id
   * @param body 处理结果
   * @param user 当前用户
   */
  @Post('comment-reports/:id/handle')
  @RequirePermissions(PERMISSIONS.commentManage)
  @OperationLog('interaction:report:handle', 'CommentReport')
  async handleReport(
    @Param('id') id: string,
    @Body(zodPipe(reportHandleSchema)) body: z.infer<typeof reportHandleSchema>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.comments.handleReport(id, body.status, user.id);
  }
}

/**
 * 通知接口。
 */
@Controller('notifications')
export class NotificationController {
  constructor(private readonly notifications: NotificationService) {}

  /**
   * 我的通知分页。
   * @param query 过滤条件
   * @param user 当前用户
   */
  @Get()
  @RequirePermissions(PERMISSIONS.notificationView)
  async list(
    @Query(zodPipe(notificationQuerySchema)) query: z.infer<typeof notificationQuerySchema>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.notifications.list(user.id, query);
  }

  /**
   * 标记已读。
   * @param body 通知 id（为空表示全部）
   * @param user 当前用户
   */
  @Post('read')
  @RequirePermissions(PERMISSIONS.notificationView)
  async markRead(@Body(zodPipe(markReadSchema)) body: z.infer<typeof markReadSchema>, @CurrentUser() user: AuthUser) {
    return this.notifications.markRead(user.id, body.ids);
  }
}
