import { Module } from '@nestjs/common';
import { ContentModelController } from './content-model.controller';
import { ContentModelService } from './content-model.service';

/** 内容模型模块 */
@Module({
  controllers: [ContentModelController],
  providers: [ContentModelService],
  exports: [ContentModelService],
})
export class ContentModelModule {}
