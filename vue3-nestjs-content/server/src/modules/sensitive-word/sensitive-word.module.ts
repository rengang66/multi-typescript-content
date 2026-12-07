import { Global, Module } from '@nestjs/common';
import { SensitiveWordController } from './sensitive-word.controller';
import { SensitiveWordService } from './sensitive-word.service';

/** 敏感词模块（全局导出，供内容提交校验复用） */
@Global()
@Module({
  controllers: [SensitiveWordController],
  providers: [SensitiveWordService],
  exports: [SensitiveWordService],
})
export class SensitiveWordModule {}
