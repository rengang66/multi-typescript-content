import { Injectable } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { BusinessException, type AuthUser, type DataScopeKind } from '../../common/src';
import { AuthPrismaService } from './prisma/auth.prisma.service';
import { AUTH_ERRORS, LOGIN_LOCK_MINUTES, LOGIN_MAX_FAILED } from './auth.constants';

/** 登录校验通过的用户实体（不含密码） */
export interface LocalUser {
  id: string;
  username: string;
  realName: string | null;
  locale: string;
  status: string;
}

/**
 * 账号校验与权限聚合：登录失败计数、锁定、角色权限合并与数据范围计算。
 */
@Injectable()
export class AccountService {
  constructor(private readonly prisma: AuthPrismaService) {}

  /**
   * 校验用户名密码（含失败计数与锁定）。
   * @param username 用户名
   * @param password 明文密码
   */
  async validateCredentials(username: string, password: string): Promise<LocalUser> {
    const user = await this.prisma.user.findUnique({ where: { username } });
    if (!user) {
      throw new BusinessException(AUTH_ERRORS.INVALID_CREDENTIALS, 'error.auth.invalidCredentials', 401);
    }
    if (user.status !== 'ACTIVE') {
      throw new BusinessException(AUTH_ERRORS.USER_DISABLED, 'error.auth.userDisabled', 403);
    }
    if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      throw new BusinessException(AUTH_ERRORS.ACCOUNT_LOCKED, 'error.auth.accountLocked', 423, {
        until: user.lockedUntil.toISOString(),
      });
    }

    const matched = user.passwordHash ? await bcrypt.compare(password, user.passwordHash) : false;
    if (!matched) {
      const failedCount = user.failedCount + 1;
      const lockedUntil =
        failedCount >= LOGIN_MAX_FAILED ? new Date(Date.now() + LOGIN_LOCK_MINUTES * 60 * 1000) : null;
      await this.prisma.write(() =>
        this.prisma.user.update({ where: { id: user.id }, data: { failedCount, lockedUntil } }),
      );
      if (lockedUntil) {
        throw new BusinessException(AUTH_ERRORS.ACCOUNT_LOCKED, 'error.auth.accountLocked', 423, {
          until: lockedUntil.toISOString(),
        });
      }
      throw new BusinessException(AUTH_ERRORS.INVALID_CREDENTIALS, 'error.auth.invalidCredentials', 401, {
        remaining: LOGIN_MAX_FAILED - failedCount,
      });
    }

    if (user.failedCount !== 0 || user.lockedUntil) {
      await this.prisma.write(() =>
        this.prisma.user.update({ where: { id: user.id }, data: { failedCount: 0, lockedUntil: null } }),
      );
    }

    return {
      id: user.id,
      username: user.username,
      realName: user.realName,
      locale: user.locale,
      status: user.status,
    };
  }

  /**
   * 聚合用户的角色、权限与数据范围，供 JWT 策略与 /auth/me 使用。
   * @param userId 用户 id
   */
  async buildAuthUser(userId: string): Promise<AuthUser> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new BusinessException(AUTH_ERRORS.TOKEN_INVALID, 'error.auth.tokenInvalid', 401);
    }
    if (user.status !== 'ACTIVE') {
      throw new BusinessException(AUTH_ERRORS.USER_DISABLED, 'error.auth.userDisabled', 403);
    }

    const userRoles = await this.prisma.userRole.findMany({ where: { userId } });
    const roleIds = userRoles.map((item) => item.roleId);
    const roles = roleIds.length
      ? await this.prisma.role.findMany({ where: { id: { in: roleIds } } })
      : [];
    const rolePerms = roleIds.length
      ? await this.prisma.rolePermission.findMany({ where: { roleId: { in: roleIds } } })
      : [];
    const permissionIds = Array.from(new Set(rolePerms.map((item) => item.permissionId)));
    const perms = permissionIds.length
      ? await this.prisma.permission.findMany({ where: { id: { in: permissionIds } } })
      : [];

    const isSuper = roles.some((role) => role.code === 'SUPER_ADMIN');
    const scopeRank: Record<DataScopeKind, number> = { ALL: 0, SITE: 1, CATEGORY: 2, SELF: 3 };
    let dataScope: DataScopeKind = 'SELF';
    if (roles.length > 0) {
      dataScope = roles
        .map((role) => role.dataScope as DataScopeKind)
        .sort((a, b) => scopeRank[a] - scopeRank[b])[0];
    }
    const scopeValue = Array.from(
      new Set(
        roles.flatMap((role) => {
          if (!role.scopeValue) return [] as string[];
          try {
            const parsed = JSON.parse(role.scopeValue) as unknown;
            return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
          } catch {
            return [];
          }
        }),
      ),
    );

    return {
      id: user.id,
      username: user.username,
      realName: user.realName,
      locale: user.locale,
      roles: roles.map((role) => role.code),
      permissions: isSuper ? ['*'] : perms.map((perm) => perm.code),
      dataScope: isSuper ? 'ALL' : dataScope,
      scopeValue,
    };
  }
}
