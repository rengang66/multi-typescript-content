import { Global, Module } from '@nestjs/common';
import { AI_AUDIT_ADAPTER } from './ai-audit.adapter';
import { MockAiAuditAdapter } from './mock-ai-audit.adapter';

/** AI 审核基础设施模块 */
@Global()
@Module({
  providers: [{ provide: AI_AUDIT_ADAPTER, useClass: MockAiAuditAdapter }],
  exports: [AI_AUDIT_ADAPTER],
})
export class AiAuditModule {}
