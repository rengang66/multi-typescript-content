import { Injectable, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Response } from 'express';
import * as bcrypt from 'bcryptjs';
import {
  BusinessException,
  randomToken,
  sha256,
  type AuthUser,
} from '../../common/src';
import { AccountService, type LocalUser } from './account.service';
import {
  ACCESS_TOKEN_TTL_SECONDS,
  AUTH_ERRORS,
  PASSWORD_MAX_AGE_DAYS,
  PASSWORD_PATTERN,
  REFRESH_COOKIE,
} from './auth.constants';
import { AuthPrismaService } from './prisma/auth.prisma.service';

/** 登录结果 */
export interface LoginResult {
  accessToken: string;
  expiresIn: number;
  user: AuthUser;
  mustChangePassword: boolean;
}

/**
 * 认证服务：本地登录、Refresh 轮换、登出、改密与 SSO 用户映射。
 */
@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: AuthPrismaService,
    private readonly account: AccountService,
    private readonly jwt: JwtService,
  ) {}

  /**
   * 本地登录并写入 Refresh Cookie。
   * @param user 已通过 LocalStrategy 校验的用户
   * @param res 响应对象
   */
  async login(user: LocalUser, res: Response): Promise<LoginResult> {
    return this.issueSession(user.id, res);
  }

  /**
   * 使用 Refresh Cookie 轮换令牌。
   * @param rawToken Cookie 中的 Refresh Token
   * @param res 响应对象
   */
  async refresh(rawToken: string | undefined, res: Response): Promise<LoginResult> {
    if (!rawToken) {
      throw new BusinessException(AUTH_ERRORS.TOKEN_INVALID, 'error.auth.tokenInvalid', 401);
    }
    const tokenHash = sha256(rawToken);
    const record = await this.prisma.refreshToken.findUnique({ where: { tokenHash } });
    if (!record || record.revoked || record.expiresAt.getTime() <= Date.now()) {
      throw new BusinessException(AUTH_ERRORS.TOKEN_INVALID, 'error.auth.tokenInvalid', 401);
    }
    // 轮换：旧 token 立即吊销，降低重放风险
    await this.prisma.write(() =>
      this.prisma.refreshToken.update({ where: { id: record.id }, data: { revoked: true } }),
    );
    return this.issueSession(record.userId, res);
  }

  /**
   * 登出：吊销 Refresh Token 并清除 Cookie。
   * @param rawToken Cookie 中的 Refresh Token
   * @param res 响应对象
   */
  async logout(rawToken: string | undefined, res: Response): Promise<{ success: boolean }> {
    if (rawToken) {
      await this.prisma.write(async () => {
        await this.prisma.refreshToken.updateMany({
          where: { tokenHash: sha256(rawToken), revoked: false },
          data: { revoked: true },
        });
      });
    }
    res.clearCookie(REFRESH_COOKIE, { path: '/api/v1/auth' });
    return { success: true };
  }

  /**
   * 当前用户信息（含角色、权限、数据范围）。
   * @param userId 用户 id
   */
  async me(userId: string): Promise<Omit<LoginResult, 'accessToken' | 'expiresIn'>> {
    const user = await this.account.buildAuthUser(userId);
    const record = await this.prisma.user.findUnique({ where: { id: userId } });
    return { user, mustChangePassword: this.isPasswordExpired(record?.passwordChangedAt ?? null) };
  }

  /**
   * 修改密码（校验旧密码、复杂度与 90 天策略）。
   * @param userId 用户 id
   * @param oldPassword 旧密码
   * @param newPassword 新密码
   */
  async changePassword(userId: string, oldPassword: string, newPassword: string): Promise<{ success: boolean }> {
    if (!PASSWORD_PATTERN.test(newPassword)) {
      throw new BusinessException(AUTH_ERRORS.PASSWORD_POLICY, 'error.auth.passwordPolicy', 400);
    }
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user?.passwordHash) {
      throw new BusinessException(AUTH_ERRORS.INVALID_CREDENTIALS, 'error.auth.invalidCredentials', 400);
    }
    const matched = await bcrypt.compare(oldPassword, user.passwordHash);
    if (!matched) {
      throw new BusinessException(AUTH_ERRORS.INVALID_CREDENTIALS, 'error.auth.invalidCredentials', 400);
    }
    const passwordHash = await bcrypt.hash(newPassword, 12);
    await this.prisma.write(async () => {
      await this.prisma.user.update({
        where: { id: userId },
        data: { passwordHash, passwordChangedAt: new Date() },
      });
      // 改密后吊销全部 Refresh Token
      await this.prisma.refreshToken.updateMany({ where: { userId }, data: { revoked: true } });
    });
    return { success: true };
  }

  /**
   * SSO 登录：按 ssoSubject upsert 本地用户并签发本系统令牌。
   * @param profile OIDC profile
   * @param res 响应对象
   */
  async loginWithSso(profile: { sub: string; name?: string; email?: string }, res: Response): Promise<LoginResult> {
    if (!profile?.sub) {
      throw new BusinessException(AUTH_ERRORS.TOKEN_INVALID, 'error.auth.ssoInvalid', 401);
    }
    let user = await this.prisma.user.findUnique({ where: { ssoSubject: profile.sub } });
    if (!user) {
      const username = `sso_${sha256(profile.sub).slice(0, 12)}`;
      user = await this.prisma.write(() =>
        this.prisma.user.create({
          data: {
            username,
            ssoSubject: profile.sub,
            realName: profile.name ?? username,
            email: profile.email,
            passwordChangedAt: new Date(),
          },
        }),
      );
      const editorRole = await this.prisma.role.findUnique({ where: { code: 'EDITOR' } });
      if (editorRole) {
        await this.prisma.write(() =>
          this.prisma.userRole.create({ data: { userId: user!.id, roleId: editorRole.id } }),
        );
      }
      this.logger.log(`SSO 首次登录，已创建本地用户 ${username}`);
    }
    return this.issueSession(user.id, res);
  }

  /**
   * 签发 Access + Refresh，并写 Cookie。
   * @param userId 用户 id
   * @param res 响应对象
   */
  private async issueSession(userId: string, res: Response): Promise<LoginResult> {
    const authUser = await this.account.buildAuthUser(userId);
    const accessToken = this.jwt.sign(
      { sub: authUser.id, username: authUser.username, roles: authUser.roles },
      { expiresIn: ACCESS_TOKEN_TTL_SECONDS },
    );

    const refreshToken = randomToken(48);
    const days = Number(process.env.REFRESH_TTL_DAYS ?? 7);
    const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    await this.prisma.write(() =>
      this.prisma.refreshToken.create({
        data: { userId, tokenHash: sha256(refreshToken), expiresAt },
      }),
    );

    res.cookie(REFRESH_COOKIE, refreshToken, {
      httpOnly: true,
      sameSite: 'strict',
      secure: process.env.NODE_ENV === 'production',
      path: '/api/v1/auth',
      maxAge: days * 24 * 60 * 60 * 1000,
    });

    const record = await this.prisma.user.findUnique({ where: { id: userId } });
    return {
      accessToken,
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      user: authUser,
      mustChangePassword: this.isPasswordExpired(record?.passwordChangedAt ?? null),
    };
  }

  /**
   * 判断密码是否超过 90 天有效期。
   * @param changedAt 上次改密时间
   */
  private isPasswordExpired(changedAt: Date | null): boolean {
    if (!changedAt) return false;
    return Date.now() - changedAt.getTime() > PASSWORD_MAX_AGE_DAYS * 24 * 60 * 60 * 1000;
  }
}
