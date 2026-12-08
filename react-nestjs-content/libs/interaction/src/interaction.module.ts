import { Module } from '@nestjs/common';
import { ConfigModule } from '../../config/src';
import { ContentModule } from '../../content/src';
import { CommentService } from './comment.service';
import { CommentController, NotificationController } from './interaction.controller';
import { InteractionPrismaService } from './prisma/interaction.prisma.service';
import {
  EmailChannelAdapter,
  InboxChannelAdapter,
  NotificationService,
  SmsChannelAdapter,
} from './notification.service';

/**
 * 互动模块：评论、举报处理与站内通知（邮件/短信为占位通道）。
 */
@Module({
  imports: [ConfigModule, ContentModule],
  controllers: [CommentController, NotificationController],
  providers: [
    InteractionPrismaService,
    CommentService,
    NotificationService,
    InboxChannelAdapter,
    EmailChannelAdapter,
    SmsChannelAdapter,
  ],
  exports: [InteractionPrismaService, CommentService, NotificationService],
})
export class InteractionModule {}
