import { Global, Module } from '@nestjs/common';
import { OperationLogController } from './operation-log.controller';
import { OperationLogService } from './operation-log.service';
import { LogInterceptor } from './log.interceptor';

/** 操作日志模块 */
@Global()
@Module({
  controllers: [OperationLogController],
  providers: [OperationLogService, LogInterceptor],
  exports: [OperationLogService, LogInterceptor],
})
export class OperationLogModule {}
