import { Module } from '@nestjs/common';
import { OpenApiController } from './open-api.controller';
import { OpenApiService } from './open-api.service';
import { OpenApiGuard } from './open-api.guard';
import { MediaModule } from '../media/media.module';

/** 开放 API 模块 */
@Module({
  imports: [MediaModule],
  controllers: [OpenApiController],
  providers: [OpenApiService, OpenApiGuard],
  exports: [OpenApiService],
})
export class OpenApiModule {}
