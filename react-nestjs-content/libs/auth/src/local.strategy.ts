import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy } from 'passport-local';
import { AccountService, type LocalUser } from './account.service';

/**
 * 本地账号密码策略。
 */
@Injectable()
export class LocalStrategy extends PassportStrategy(Strategy, 'local') {
  constructor(private readonly account: AccountService) {
    super({ usernameField: 'username', passwordField: 'password' });
  }

  /**
   * @param username 用户名
   * @param password 密码
   */
  async validate(username: string, password: string): Promise<LocalUser> {
    if (!username || !password) throw new UnauthorizedException();
    return this.account.validateCredentials(username, password);
  }
}
