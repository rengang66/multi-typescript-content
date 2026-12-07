import { Body, Controller, Get, Ip, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { CurrentUser, Public } from '../../common/decorators';

/** 认证接口 */
@ApiTags('认证')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  /** 获取图形验证码 */
  @Public()
  @Get('captcha')
  @ApiOperation({ summary: '获取图形验证码' })
  captcha() {
    return this.authService.createCaptcha();
  }

  /** 账号密码登录 */
  @Public()
  @Post('login')
  @ApiOperation({ summary: '账号密码登录' })
  login(@Body() dto: LoginDto, @Ip() ip: string) {
    return this.authService.login(dto, ip);
  }

  /** 刷新 access token */
  @Public()
  @Post('refresh')
  @ApiOperation({ summary: '刷新访问令牌' })
  refresh(@Body() dto: RefreshTokenDto) {
    return this.authService.refresh(dto);
  }

  /** 登出 */
  @Post('logout')
  @ApiOperation({ summary: '登出并作废 refreshToken' })
  logout(@Body() dto: RefreshTokenDto) {
    return this.authService.logout(dto);
  }

  /** 获取个人权限上下文 */
  @Get('profile')
  @ApiOperation({ summary: '获取个人信息与权限菜单' })
  profile(@CurrentUser('id') userId: string) {
    return this.authService.getProfile(userId);
  }

  /** SSO 登录地址（预留） */
  @Public()
  @Get('sso/login')
  @ApiOperation({ summary: 'SSO 登录（预留）' })
  ssoLogin() {
    return this.authService.getSsoLoginUrl();
  }
}
