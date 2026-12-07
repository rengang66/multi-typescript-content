import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { LoggerModule } from 'nestjs-pino';
import configuration from './config/configuration';
import { PrismaModule } from './prisma/prisma.module';
import { DataScopeModule } from './modules/data-scope/data-scope.module';
import { StorageModule } from './infra/storage/storage.module';
import { SsoModule } from './infra/sso/sso.module';
import { AiAuditModule } from './infra/ai-audit/ai-audit.module';
import { NotifyModule } from './modules/notify/notify.module';
import { SystemConfigModule } from './modules/config/config.module';
import { OperationLogModule } from './modules/operation-log/operation-log.module';
import { SensitiveWordModule } from './modules/sensitive-word/sensitive-word.module';
import { AuthModule } from './modules/auth/auth.module';
import { UserModule } from './modules/user/user.module';
import { RoleModule } from './modules/role/role.module';
import { SiteModule } from './modules/site/site.module';
import { CategoryModule } from './modules/category/category.module';
import { ContentModelModule } from './modules/content-model/content-model.module';
import { ContentModule } from './modules/content/content.module';
import { AuditModule } from './modules/audit/audit.module';
import { PublishModule } from './modules/publish/publish.module';
import { MediaModule } from './modules/media/media.module';
import { TagModule } from './modules/tag/tag.module';
import { ClassificationModule } from './modules/classification/classification.module';
import { RecommendModule } from './modules/recommend/recommend.module';
import { CommentModule } from './modules/comment/comment.module';
import { StatsModule } from './modules/stats/stats.module';
import { OpenApiModule } from './modules/open-api/open-api.module';
import { HealthModule } from './modules/health/health.module';
import { SchedulerModule } from './scheduler/scheduler.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { PermGuard } from './common/guards/perm.guard';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { LogInterceptor } from './modules/operation-log/log.interceptor';

/**
 * 根模块：装配全部业务模块与全局守卫/拦截器/过滤器。
 */
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      envFilePath: ['.env', '.env.local'],
    }),
    LoggerModule.forRoot({
      pinoHttp: {
        level: process.env.LOG_LEVEL ?? 'info',
        transport:
          process.env.NODE_ENV === 'production'
            ? undefined
            : {
                target: 'pino-pretty',
                options: { singleLine: true, colorize: true, translateTime: 'SYS:standard' },
              },
      },
    }),
    PrismaModule,
    DataScopeModule,
    StorageModule,
    SsoModule,
    AiAuditModule,
    NotifyModule,
    SystemConfigModule,
    OperationLogModule,
    SensitiveWordModule,
    AuthModule,
    UserModule,
    RoleModule,
    SiteModule,
    CategoryModule,
    ContentModelModule,
    MediaModule,
    TagModule,
    ClassificationModule,
    RecommendModule,
    ContentModule,
    AuditModule,
    PublishModule,
    CommentModule,
    StatsModule,
    OpenApiModule,
    HealthModule,
    SchedulerModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PermGuard },
    { provide: APP_INTERCEPTOR, useClass: TransformInterceptor },
    { provide: APP_INTERCEPTOR, useClass: LogInterceptor },
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
  ],
})
export class AppModule {}
