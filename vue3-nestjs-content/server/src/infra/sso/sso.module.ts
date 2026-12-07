import { Global, Module } from '@nestjs/common';
import { SSO_ADAPTER } from './sso.adapter';
import { MockSsoAdapter } from './mock-sso.adapter';

/** SSO 基础设施模块：通过 token 注入适配器，新增实现仅需替换 provider */
@Global()
@Module({
  providers: [{ provide: SSO_ADAPTER, useClass: MockSsoAdapter }],
  exports: [SSO_ADAPTER],
})
export class SsoModule {}
