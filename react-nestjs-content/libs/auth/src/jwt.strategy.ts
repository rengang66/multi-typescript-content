import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { AuthUser } from '../../common/src';
import { AccountService } from './account.service';

/** JWT payload */
interface JwtPayload {
  sub: string;
  username: string;
  roles: string[];
}

/**
 * Access Token 策略：每次请求按 userId 重新聚合权限，保证授权变更即时生效。
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(private readonly account: AccountService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: process.env.JWT_SECRET ?? 'dev-only-jwt-secret',
    });
  }

  /**
   * @param payload JWT 载荷
   * @returns 注入 req.user 的认证用户
   */
  async validate(payload: JwtPayload): Promise<AuthUser> {
    return this.account.buildAuthUser(payload.sub);
  }
}
