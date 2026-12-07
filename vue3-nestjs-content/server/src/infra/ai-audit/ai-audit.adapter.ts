/** AI 审核适配器接口（图片审核预留） */
export interface AiAuditResult {
  pass: boolean;
  reason?: string;
}

export interface AiAuditAdapter {
  /** 审核单张图片 URL */
  audit(url: string): Promise<AiAuditResult>;
}

/** AI 审核适配器注入 token */
export const AI_AUDIT_ADAPTER = Symbol('AI_AUDIT_ADAPTER');
