import { Global, Module } from '@nestjs/common';
import { STORAGE_ADAPTER } from './storage.adapter';
import { LocalStorageAdapter } from './local-storage.adapter';

/** 存储基础设施模块：通过 token 注入适配器，新增 OSS/COS/S3 实现仅需替换 provider */
@Global()
@Module({
  providers: [{ provide: STORAGE_ADAPTER, useClass: LocalStorageAdapter }],
  exports: [STORAGE_ADAPTER],
})
export class StorageModule {}
