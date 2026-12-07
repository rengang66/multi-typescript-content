import { Global, Module } from '@nestjs/common';
import { ConfigController } from './config.controller';
import { SystemConfigService } from './system-config.service';

/**
 * 系统配置模块（全局）：导出 SystemConfigService，供其它模块直接注入。
 * 注意类名使用 SystemConfigModule，避免与 @nestjs/config 的 ConfigModule 重名。
 */
@Global()
@Module({
  controllers: [ConfigController],
  providers: [SystemConfigService],
  exports: [SystemConfigService],
})
export class SystemConfigModule {}
