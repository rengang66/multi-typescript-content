import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';
import {
  AllExceptionsFilter,
  CommonModule,
  JwtAuthGuard,
  PermissionsGuard,
  TransformInterceptor,
} from '../../../libs/common/src';
import { AuthModule, OperationLogInterceptor } from '../../../libs/auth/src';
import { ConfigModule } from '../../../libs/config/src';
import { ContentModule } from '../../../libs/content/src';
import { PublishModule } from '../../../libs/publish/src';
import { MediaModule } from '../../../libs/media/src';
import { InteractionModule } from '../../../libs/interaction/src';
import { AnalyticsModule } from '../../../libs/analytics/src';
import { SchedulerModule } from '../../../libs/scheduler/src';
import { HealthController } from './health.controller';

/**
 * 应用根模块：组合七个业务模块与全局守卫/拦截器/过滤器。
 */
@Module({
  imports: [
    EventEmitterModule.forRoot({ maxListeners: 50 }),
    ScheduleModule.forRoot(),
    CommonModule,
    AuthModule,
    ConfigModule,
    ContentModule,
    PublishModule,
    MediaModule,
    InteractionModule,
    AnalyticsModule,
    SchedulerModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    { provide: APP_INTERCEPTOR, useClass: TransformInterceptor },
    { provide: APP_INTERCEPTOR, useClass: OperationLogInterceptor },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
