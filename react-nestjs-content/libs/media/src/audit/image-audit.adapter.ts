import { Injectable, Logger } from '@nestjs/common';
import { MEDIA_AUDIT_STATUS } from '../media.constants';

/** 待审核媒体最小信息 */
export interface AuditableMedia {
  id: string;
  url: string;
  mimeType: string;
}

/**
 * 图片审核适配器接口：预留云审核实现位。
 */
export interface ImageAuditAdapter {
  readonly provider: string;
  audit(media: AuditableMedia): Promise<string>;
}

/**
 * 占位实现：返回 SKIPPED 并记录日志，不得被当作“审核通过”。
 */
@Injectable()
export class NoopImageAuditAdapter implements ImageAuditAdapter {
  readonly provider = 'NOOP';
  private readonly logger = new Logger(NoopImageAuditAdapter.name);

  /**
   * @param media 媒体
   */
  async audit(media: AuditableMedia): Promise<string> {
    this.logger.warn(`[PLACEHOLDER][ImageAudit] 未接入云审核，返回 SKIPPED：${media.id}`);
    return MEDIA_AUDIT_STATUS.SKIPPED;
  }
}
