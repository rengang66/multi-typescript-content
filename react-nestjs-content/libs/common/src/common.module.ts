import { Global, Module } from '@nestjs/common';
import { JobHandlerRegistry, OutboxHandlerRegistry } from './registries';

/**
 * 公共模块：提供跨模块共享的注册表（全局单例）。
 */
@Global()
@Module({
  providers: [OutboxHandlerRegistry, JobHandlerRegistry],
  exports: [OutboxHandlerRegistry, JobHandlerRegistry],
})
export class CommonModule {}
