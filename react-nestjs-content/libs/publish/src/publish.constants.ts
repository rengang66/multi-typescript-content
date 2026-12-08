/** 发布渠道 */
export const PUBLISH_CHANNELS = ['WEB', 'APP', 'MINIAPP', 'H5', 'THIRD_PARTY'] as const;
export type PublishChannel = (typeof PUBLISH_CHANNELS)[number];

/** 发布状态（与 Prisma 存储值一致） */
export const PUBLISH_STATUS = {
  PENDING: 'PENDING',
  SUCCESS: 'SUCCESS',
  FAILED: 'FAILED',
  RETRYING: 'RETRYING',
  PARTIAL: 'PARTIAL',
  OFFLINE: 'OFFLINE',
} as const;

/** publish 模块错误码（3xxxx 段） */
export const PUBLISH_ERRORS = {
  CATEGORY_CYCLE: 30001,
  CHANNEL_NOT_FOUND: 30002,
  CHANNEL_FAILED: 30003,
} as const;

/** 失败重试退避（秒）：30s / 2min / 10min */
export const RETRY_BACKOFF_SECONDS = [30, 120, 600];
