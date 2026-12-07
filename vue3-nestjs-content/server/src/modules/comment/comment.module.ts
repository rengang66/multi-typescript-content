import { Module } from '@nestjs/common';
import { CommentController } from './comment.controller';
import { CommentService } from './comment.service';

/** 评论模块（依赖全局的 PrismaModule / SensitiveWordModule / SystemConfigModule） */
@Module({
  controllers: [CommentController],
  providers: [CommentService],
  exports: [CommentService],
})
export class CommentModule {}
