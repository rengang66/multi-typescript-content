/** media 模块错误码（4xxxx 段） */
export const MEDIA_ERRORS = {
  MIME_NOT_ALLOWED: 40001,
  MAGIC_MISMATCH: 40002,
  FILE_TOO_LARGE: 40003,
  MEDIA_IN_USE: 40004,
  CHUNK_INCOMPLETE: 40005,
  DRIVER_NOT_FOUND: 40006,
} as const;

/** 媒体类型与审核状态 */
export const MEDIA_AUDIT_STATUS = {
  SKIPPED: 'SKIPPED',
  PENDING: 'PENDING',
  PASS: 'PASS',
  REJECT: 'REJECT',
} as const;

/** 缩略图宽度（像素） */
export const THUMBNAIL_WIDTH = 320;
