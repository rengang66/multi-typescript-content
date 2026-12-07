import { Injectable, Logger } from '@nestjs/common';
import { AiAuditAdapter, AiAuditResult } from './ai-audit.adapter';

/**
 * Mock AI 审核适配器：恒返回通过，真实实现替换此 provider 即可。
 */
@Injectable()
export class MockAiAuditAdapter implements AiAuditAdapter {
  private readonly logger = new Logger(MockAiAuditAdapter.name);

  /** 审核图片（Mock 恒通过） */
  async audit(url: string): Promise<AiAuditResult> {
    this.logger.debug(`[AI-AUDIT] 跳过图片审核：${url}`);
    return { pass: true };
  }
}
