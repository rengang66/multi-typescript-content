import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigModule } from '../../config/src';
import { AccountService } from './account.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtStrategy } from './jwt.strategy';
import { LocalStrategy } from './local.strategy';
import { OidcStrategy } from './oidc.strategy';
import { OperationLogController } from './operation-log.controller';
import { OperationLogInterceptor } from './operation-log.interceptor';
import { OperationLogService } from './operation-log.service';
import { AuthPrismaService } from './prisma/auth.prisma.service';
import { PermissionController, RoleController } from './role.controller';
import { RoleService } from './role.service';
import { UserController } from './user.controller';
import { UserService } from './user.service';

/**
 * 认证与权限模块：本地登录、OIDC、JWT/Refresh、用户角色权限与操作日志。
 */
@Module({
  imports: [
    PassportModule,
    JwtModule.registerAsync({
      useFactory: () => ({
        secret: process.env.JWT_SECRET ?? 'dev-only-jwt-secret',
        signOptions: { expiresIn: process.env.JWT_ACCESS_TTL ?? '15m' },
      }),
    }),
    ConfigModule,
  ],
  controllers: [
    AuthController,
    UserController,
    RoleController,
    PermissionController,
    OperationLogController,
  ],
  providers: [
    AuthPrismaService,
    AccountService,
    AuthService,
    UserService,
    RoleService,
    OperationLogService,
    OperationLogInterceptor,
    JwtStrategy,
    LocalStrategy,
    OidcStrategy,
  ],
  exports: [AuthPrismaService, AccountService, OperationLogService, OperationLogInterceptor, JwtStrategy],
})
export class AuthModule {}
