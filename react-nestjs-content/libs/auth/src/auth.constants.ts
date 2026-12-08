/** auth 模块错误码（1xxxx 段） */
export const AUTH_ERRORS = {
  INVALID_CREDENTIALS: 10001,
  ACCOUNT_LOCKED: 10002,
  PASSWORD_EXPIRED: 10003,
  TOKEN_INVALID: 10004,
  SSO_NOT_CONFIGURED: 10005,
  PASSWORD_POLICY: 10006,
  USER_DISABLED: 10007,
  USERNAME_EXISTS: 10008,
  ROLE_IN_USE: 10009,
} as const;

/** 密码复杂度：至少 8 位且包含大小写与数字 */
export const PASSWORD_PATTERN = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;

/** 密码有效期（天） */
export const PASSWORD_MAX_AGE_DAYS = 90;

/** 连续登录失败锁定阈值 */
export const LOGIN_MAX_FAILED = 5;

/** 锁定时长（分钟） */
export const LOGIN_LOCK_MINUTES = 30;

/** Access Token 默认有效期（秒） */
export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;

/** Refresh Cookie 名称 */
export const REFRESH_COOKIE = 'cms_refresh';
