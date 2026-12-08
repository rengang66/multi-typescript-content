import { Module } from '@nestjs/common';
import { ConfigModule } from '../../config/src';
import { NoopImageAuditAdapter } from './audit/image-audit.adapter';
import { MediaController } from './media.controller';
import { MediaService } from './media.service';
import { MediaPrismaService } from './prisma/media.prisma.service';

/**
 * 媒体模块：上传、分片、缩略图、引用保护与文件夹。
 */
@Module({
  imports: [ConfigModule],
  controllers: [MediaController],
  providers: [
    MediaPrismaService,
    MediaService,
    { provide: 'IMAGE_AUDIT_ADAPTER', useClass: NoopImageAuditAdapter },
  ],
  exports: [MediaPrismaService, MediaService],
})
export class MediaModule {}
