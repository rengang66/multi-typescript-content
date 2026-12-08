import { Body, Controller, Get, Post, Put, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { CurrentUser, Public, zodPipe, type AuthUser } from '../../common/src';
import { AuthService } from './auth.service';
import { LocalAuthGuard, OidcAuthGuard } from './auth.guards';
import { REFRESH_COOKIE } from './auth.constants';
import { changePasswordSchema, loginSchema } from './auth.dto';
import type { LocalUser } from './account.service';

type CookieRequest = Request & { cookies?: Record<string, string> };

/**
 * 认证接口：本地登录、SSO、刷新、登出、当前用户与改密。
 */
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  /**
   * 本地登录（失败计数与锁定在 LocalStrategy 内处理）。
   * @param req 请求（req.user 由策略注入）
   * @param res 响应（写 Refresh Cookie）
   */
  @Public()
  @UseGuards(LocalAuthGuard)
  @Post('login')
  async login(
    @Req() req: Request & { user: LocalUser },
    @Res({ passthrough: true }) res: Response,
    @Body(zodPipe(loginSchema)) _body: z.infer<typeof loginSchema>,
  ) {
    return this.auth.login(req.user, res);
  }

  /** SSO 登录：重定向到 IdP */
  @Public()
  @UseGuards(OidcAuthGuard)
  @Get('sso/login')
  ssoLogin(): void {
    // passport 在守卫内完成重定向
  }

  /**
   * SSO 回调：签发本地令牌并重定向前端。
   * @param req 请求（req.user 为 OIDC profile）
   * @param res 响应
   */
  @Public()
  @UseGuards(OidcAuthGuard)
  @Get('sso/callback')
  async ssoCallback(
    @Req() req: Request & { user?: { sub: string; name?: string; email?: string } },
    @Res() res: Response,
  ): Promise<void> {
    const result = await this.auth.loginWithSso(req.user ?? { sub: '' }, res);
    const origin = process.env.CORS_ORIGIN || 'http://localhost:5173';
    res.redirect(`${origin}/sso/callback#access_token=${encodeURIComponent(result.accessToken)}`);
  }

  /**
   * 刷新令牌（轮换旧 Refresh Token）。
   * @param req 请求
   * @param res 响应
   */
  @Public()
  @Post('refresh')
  async refresh(@Req() req: CookieRequest, @Res({ passthrough: true }) res: Response) {
    return this.auth.refresh(req.cookies?.[REFRESH_COOKIE], res);
  }

  /**
   * 登出：吊销 Refresh 并清除 Cookie。
   * @param req 请求
   * @param res 响应
   */
  @Public()
  @Post('logout')
  async logout(@Req() req: CookieRequest, @Res({ passthrough: true }) res: Response) {
    return this.auth.logout(req.cookies?.[REFRESH_COOKIE], res);
  }

  /**
   * 当前用户信息。
   * @param user 认证用户
   */
  @Get('me')
  async me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user.id);
  }

  /**
   * 修改密码。
   * @param user 认证用户
   * @param body 旧/新密码
   */
  @Put('password')
  async changePassword(
    @CurrentUser() user: AuthUser,
    @Body(zodPipe(changePasswordSchema)) body: z.infer<typeof changePasswordSchema>,
  ) {
    return this.auth.changePassword(user.id, body.oldPassword, body.newPassword);
  }
}
