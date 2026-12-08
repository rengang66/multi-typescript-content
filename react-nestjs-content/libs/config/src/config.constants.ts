/** 配置键规范（与设计文档 §9.1 一致） */
export const CONFIG_KEYS = {
  oidcIssuer: 'auth.oidc.issuer',
  oidcAuthorizationEndpoint: 'auth.oidc.authorizationEndpoint',
  oidcTokenEndpoint: 'auth.oidc.tokenEndpoint',
  oidcUserinfoEndpoint: 'auth.oidc.userinfoEndpoint',
  oidcClientId: 'auth.oidc.clientId',
  oidcClientSecret: 'auth.oidc.clientSecret',
  oidcRedirectUri: 'auth.oidc.redirectUri',
  oidcScopes: 'auth.oidc.scopes',
  storageDriver: 'storage.driver',
  uploadMaxSize: 'upload.maxSize',
  watermarkEnabled: 'watermark.enabled',
  watermarkText: 'watermark.text',
  imageCompress: 'image.compress',
  commentMode: 'comment.mode',
  auditTimeoutHours: 'audit.timeoutHours',
  notifyChannels: 'notify.channels',
  analyticsEnabled: 'analytics.enabled',
  backupEnabled: 'backup.enabled',
  publishChannels: 'publish.channels',
} as const;

/** 配置分组 */
export const CONFIG_GROUP = {
  auth: 'auth',
  storage: 'storage',
  upload: 'upload',
  watermark: 'watermark',
  comment: 'comment',
  audit: 'audit',
  notify: 'notify',
  analytics: 'analytics',
  backup: 'backup',
  publish: 'publish',
} as const;

/** 初始配置种子（encrypted 项不写默认值，由部署注入） */
export const CONFIG_SEEDS: Array<{ key: string; value: string; group: string; encrypted?: boolean }> = [
  { key: CONFIG_KEYS.storageDriver, value: 'LOCAL', group: CONFIG_GROUP.storage },
  { key: CONFIG_KEYS.uploadMaxSize, value: '5242880', group: CONFIG_GROUP.upload },
  { key: CONFIG_KEYS.watermarkEnabled, value: 'false', group: CONFIG_GROUP.watermark },
  { key: CONFIG_KEYS.watermarkText, value: 'CMS', group: CONFIG_GROUP.watermark },
  { key: CONFIG_KEYS.imageCompress, value: 'true', group: CONFIG_GROUP.upload },
  { key: CONFIG_KEYS.commentMode, value: 'PRE_AUDIT', group: CONFIG_GROUP.comment },
  { key: CONFIG_KEYS.auditTimeoutHours, value: '24', group: CONFIG_GROUP.audit },
  { key: CONFIG_KEYS.notifyChannels, value: 'INBOX', group: CONFIG_GROUP.notify },
  { key: CONFIG_KEYS.analyticsEnabled, value: 'true', group: CONFIG_GROUP.analytics },
  { key: CONFIG_KEYS.backupEnabled, value: 'true', group: CONFIG_GROUP.backup },
  { key: CONFIG_KEYS.publishChannels, value: 'WEB,APP,MINIAPP,H5', group: CONFIG_GROUP.publish },
  { key: CONFIG_KEYS.oidcScopes, value: 'openid profile email', group: CONFIG_GROUP.auth },
];
