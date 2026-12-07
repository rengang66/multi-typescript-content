import { Global, Module } from '@nestjs/common';
import { DataScopeService } from './data-scope.service';

/** 数据权限模块（全局）：Service 层查询统一合并 buildWhere 结果 */
@Global()
@Module({
  providers: [DataScopeService],
  exports: [DataScopeService],
})
export class DataScopeModule {}
