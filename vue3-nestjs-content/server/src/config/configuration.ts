/**
 * 环境配置装载：集中声明所有配置项及默认值。
 */
export default () => ({
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: Number.parseInt(process.env.PORT ?? '3000', 10),
  apiPrefix: process.env.API_PREFIX ?? 'api',
  corsOrigins: (process.env.CORS_ORIGINS ?? 'http://localhost:5173')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean),
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET ?? 'dev-access-secret',
    refreshSecret: process.env.JWT_REFRESH_SECRET ?? 'dev-refresh-secret',
    accessExpires: process.env.JWT_ACCESS_EXPIRES ?? '2h',
    refreshExpires: process.env.JWT_REFRESH_EXPIRES ?? '7d',
  },
  aesKey: process.env.CONFIG_AES_KEY ?? '',
  upload: {
    dir: process.env.UPLOAD_DIR ?? 'uploads',
    maxSize: Number.parseInt(process.env.MAX_UPLOAD_SIZE ?? '10485760', 10),
    allowedMime: (process.env.UPLOAD_ALLOWED_MIME ?? 'image/jpeg,image/png,image/gif,image/webp')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean),
  },
  smtp: {
    host: process.env.SMTP_HOST ?? '',
    port: Number.parseInt(process.env.SMTP_PORT ?? '465', 10),
    secure: (process.env.SMTP_SECURE ?? 'true') === 'true',
    user: process.env.SMTP_USER ?? '',
    pass: process.env.SMTP_PASS ?? '',
    from: process.env.SMTP_FROM ?? '',
  },
  backup: {
    dir: process.env.BACKUP_DIR ?? 'backups',
    keepDays: Number.parseInt(process.env.BACKUP_KEEP_DAYS ?? '7', 10),
  },
  openApiTimeWindow: Number.parseInt(process.env.OPEN_API_TIME_WINDOW ?? '300', 10),
  logLevel: process.env.LOG_LEVEL ?? 'info',
});
