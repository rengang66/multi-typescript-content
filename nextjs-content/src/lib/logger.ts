import pino from 'pino'

/** 应用日志（pino）：生产 JSON 输出，开发 pretty 由 NODE_ENV 控制 */
export const logger = pino({
  level: process.env.LOG_LEVEL ?? (process.env.NODE_ENV === 'production' ? 'info' : 'debug'),
  base: { service: 'nextjs-content' },
  timestamp: pino.stdTimeFunctions.isoTime
})
