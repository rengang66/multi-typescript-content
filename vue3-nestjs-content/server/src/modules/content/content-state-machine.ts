import { BadRequestException } from '@nestjs/common';
import { CONTENT_STATUS, CONTENT_STATUS_LABELS } from '../../common/constants/status';

/**
 * 内容状态机白名单：所有状态流转必须经此文件校验。
 */
export const CONTENT_TRANSITIONS: Record<string, string[]> = {
  [CONTENT_STATUS.DRAFT]: [CONTENT_STATUS.PENDING, CONTENT_STATUS.ARCHIVED],
  [CONTENT_STATUS.PENDING]: [CONTENT_STATUS.AUDITING, CONTENT_STATUS.DRAFT, CONTENT_STATUS.REJECTED],
  [CONTENT_STATUS.AUDITING]: [CONTENT_STATUS.APPROVED, CONTENT_STATUS.REJECTED],
  [CONTENT_STATUS.REJECTED]: [CONTENT_STATUS.PENDING, CONTENT_STATUS.DRAFT, CONTENT_STATUS.ARCHIVED],
  [CONTENT_STATUS.APPROVED]: [CONTENT_STATUS.PUBLISHED, CONTENT_STATUS.OFFLINE, CONTENT_STATUS.ARCHIVED],
  [CONTENT_STATUS.PUBLISHED]: [CONTENT_STATUS.OFFLINE, CONTENT_STATUS.ARCHIVED],
  [CONTENT_STATUS.OFFLINE]: [CONTENT_STATUS.PUBLISHED, CONTENT_STATUS.ARCHIVED],
  [CONTENT_STATUS.ARCHIVED]: [CONTENT_STATUS.DRAFT],
};

/**
 * 判断状态迁移是否允许。
 * @param from 当前状态
 * @param to 目标状态
 */
export function canTransit(from: string, to: string): boolean {
  return (CONTENT_TRANSITIONS[from] ?? []).includes(to);
}

/**
 * 断言状态迁移合法，非法时抛 400。
 * @param from 当前状态
 * @param to 目标状态
 */
export function assertTransit(from: string, to: string): void {
  if (!canTransit(from, to)) {
    const fromLabel = CONTENT_STATUS_LABELS[from] ?? from;
    const toLabel = CONTENT_STATUS_LABELS[to] ?? to;
    throw new BadRequestException(`内容状态不允许从「${fromLabel}」变更为「${toLabel}」`);
  }
}
