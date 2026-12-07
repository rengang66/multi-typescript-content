import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthUser, JwtPayload } from '../../common/types';
import { pickDataScope } from '../../common/utils/data-scope';
import { USER_STATUS } from '../../common/constants/status';

/**
 * JWT 策略：校验 access token 并装载用户权限上下文。
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.get<string>('jwt.accessSecret') ?? 'dev-access-secret',
    });
  }

  /**
   * 校验通过后返回注入 request.user 的用户上下文。
   * @param payload JWT 载荷
   */
  async validate(payload: JwtPayload): Promise<AuthUser> {
    if (payload.type !== 'access') {
      throw new UnauthorizedException('令牌类型错误');
    }
    const user = await this.prisma.user.findFirst({
      where: { id: payload.sub, deletedAt: null },
      include: {
        roles: {
          include: {
            role: {
              include: { perms: { include: { permission: true } } },
            },
          },
        },
        siteScopes: true,
        catScopes: true,
      },
    });
    if (!user) throw new UnauthorizedException('用户不存在');
    if (user.status !== USER_STATUS.ACTIVE) throw new UnauthorizedException('账号不可用');
    if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      throw new UnauthorizedException('账号已锁定，请稍后再试');
    }

    const roleCodes = user.roles.map((item) => item.role.code);
    const permissions = [...new Set(user.roles.flatMap((item) => item.role.perms.map((perm) => perm.permission.code)))];
    return {
      id: user.id,
      username: user.username,
      nickname: user.nickname,
      status: user.status,
      roleCodes,
      permissions,
      dataScope: pickDataScope(user.roles.map((item) => item.role.dataScope)),
      siteIds: user.siteScopes.map((item) => item.siteId),
      categoryIds: user.catScopes.map((item) => item.categoryId),
    };
  }
}
