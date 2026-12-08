import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { static as serveStatic } from 'express';
import { AppModule } from './app.module';
import {
  appLogger,
  requireEnv,
  resolveRuntimePath,
  traceMiddleware,
  ensureDir,
} from '../../../libs/common/src';

/**
 * 启动入口：环境校验 → Nest 初始化 → 全局中间件/静态资源 → 监听端口。
 */
async function bootstrap(): Promise<void> {
  requireEnv([
    'JWT_SECRET',
    'ENCRYPT_KEY',
    'AUTH_DB_URL',
    'CONTENT_DB_URL',
    'PUBLISH_DB_URL',
    'MEDIA_DB_URL',
    'INTERACTION_DB_URL',
    'ANALYTICS_DB_URL',
    'CONFIG_DB_URL',
  ]);

  const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: appLogger });
  app.setGlobalPrefix('api/v1');
  app.set('trust proxy', 1);
  app.enableShutdownHooks();
  app.enableCors({
    origin: (process.env.CORS_ORIGIN ?? 'http://localhost:5173').split(',').map((item) => item.trim()),
    credentials: true,
  });
  app.use(cookieParser());
  app.use(traceMiddleware);
  app.useBodyParser('json', { limit: '10mb' });

  // 媒体静态目录（生产由 Nginx 直接托管更佳）
  const mediaRoot = ensureDir(resolveRuntimePath('MEDIA_ROOT', 'data/media'));
  app.use('/files', serveStatic(mediaRoot, { maxAge: '7d', fallthrough: true }));

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port, '0.0.0.0');
  appLogger.log(`CMS Server 已启动：http://localhost:${port}/api/v1`, 'Bootstrap');
}

bootstrap().catch((error) => {
  appLogger.error(error instanceof Error ? error.message : String(error), error instanceof Error ? error.stack : undefined);
  process.exit(1);
});
