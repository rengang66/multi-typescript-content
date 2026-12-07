import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Inject,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { randomToken } from '../../common/utils/crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { AuthUser, JwtPayload } from '../../common/types';
import { filterMenusByPermissions } from '../../common/constants/permissions';
import { pickDataScope } from '../../common/utils/data-scope';
import { USER_STATUS } from '../../common/constants/status';
import { SSO_ADAPTER, SsoAdapter } from '../../infra/sso/sso.adapter';
import * as svgCaptcha from 'svg-captcha';

/** 验证码缓存项 */
interface CaptchaItem {
  text: string;
  expiresAt: number;
}

/** 登录失败锁定策略 */
const FAIL_LIMIT = 5;
const LOCK_MINUTES = 15;
const CAPTCHA_TTL_MS = 5 * 60 * 1000;

/**
 * 认证服务：验证码、登录、令牌刷新/登出、个人权限上下文。
 */
@Injectable()
export class AuthService {
  private readonly captchaStore = new Map<string, CaptchaItem>();
  private readonly refreshBlacklist = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    @Inject(SSO_ADAPTER) private readonly ssoAdapter: SsoAdapter,
  ) {}

  /**
   * 生成 SVG 验证码（TTL 5 分钟，一次性使用）。
   */
  createCaptcha(): { captchaId: string; svg: string } {
    this.cleanupExpired();
    const captcha = svgCaptcha.create({
      size: 4,
      noise: 2,
      color: true,
      background: '#f0f2f5',
      width: 120,
      height: 40,
      fontSize: 46,
    });
    const captchaId = randomToken(12);
    this.captchaStore.set(captchaId, { text: captcha.text.toLowerCase(), expiresAt: Date.now() + CAPTCHA_TTL_MS });
    return { captchaId, svg: captcha.data };
  }

  /**
   * 账号密码登录：验证码 → 锁定校验 → bcrypt → 签发双令牌。
   * @param dto 登录参数
   * @param ip 客户端 IP
   */
  async login(dto: LoginDto, ip?: string) {
    this.verifyCaptcha(dto.captchaId, dto.captcha);

    const user = await this.prisma.user.findFirst({ where: { username: dto.username, deletedAt: null } });
    if (!user) {
      throw new UnauthorizedException('用户名或密码错误');
    }
    if (user.status === USER_STATUS.DISABLED) {
      throw new ForbiddenException('账号已被停用');
    }
    if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      const minutes = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000);
      throw new ForbiddenException(`账号已锁定，请 ${minutes} 分钟后再试`);
    }

    const matched = await bcrypt.compare(dto.password, user.passwordHash);
    if (!matched) {
      await this.handleLoginFailure(user.id, user.failCount);
      throw new UnauthorizedException('用户名或密码错误');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { failCount: 0, lockedUntil: null, status: USER_STATUS.ACTIVE },
    });
    const tokens = await this.issueTokens(user.id, user.username);
    return {
      ...tokens,
      user: {
        id: user.id,
        username: user.username,
        nickname: user.nickname,
        avatar: user.avatar,
      },
      loginIp: ip ?? null,
    };
  }

  /**
   * 刷新令牌：校验 refresh token、黑名单与轮换。
   * @param dto 刷新参数
   */
  async refresh(dto: RefreshTokenDto) {
    const payload = await this.verifyRefreshToken(dto.refreshToken);
    if (payload.jti && this.refreshBlacklist.has(payload.jti)) {
      throw new UnauthorizedException('refreshToken 已失效');
    }
    const user = await this.prisma.user.findFirst({ where: { id: payload.sub, deletedAt: null } });
    if (!user || user.status !== USER_STATUS.ACTIVE) {
      throw new UnauthorizedException('用户不可用');
    }
    if (payload.jti) {
      this.refreshBlacklist.set(payload.jti, payload.exp ? payload.exp * 1000 : Date.now() + 7 * 24 * 3600 * 1000);
    }
    return this.issueTokens(user.id, user.username);
  }

  /**
   * 登出：refresh token 进入内存黑名单。
   * @param dto 含 refreshToken
   */
  async logout(dto: RefreshTokenDto): Promise<{ success: boolean }> {
    try {
      const payload = await this.verifyRefreshToken(dto.refreshToken);
      if (payload.jti) {
        this.refreshBlacklist.set(payload.jti, payload.exp ? payload.exp * 1000 : Date.now() + 7 * 24 * 3600 * 1000);
      }
    } catch {
      // 已过期的令牌登出视为成功，避免前端阻塞
    }
    return { success: true };
  }

  /**
   * 获取个人信息：角色、权限码、菜单树、数据范围。
   * @param userId 用户 id
   */
  async getProfile(userId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      include: {
        department: true,
        roles: {
          include: {
            role: { include: { perms: { include: { permission: true } } } },
          },
        },
        siteScopes: true,
        catScopes: true,
      },
    });
    if (!user) throw new UnauthorizedException('用户不存在');
    const roles = user.roles.map((item) => ({
      code: item.role.code,
      name: item.role.name,
      dataScope: item.role.dataScope,
    }));
    const permissions = [...new Set(user.roles.flatMap((item) => item.role.perms.map((perm) => perm.permission.code)))];
    const dataScope = pickDataScope(roles.map((role) => role.dataScope));
    return {
      user: {
        id: user.id,
        username: user.username,
        nickname: user.nickname,
        email: user.email,
        phone: user.phone,
        avatar: user.avatar,
        department: user.department?.name ?? null,
      },
      roles,
      permissions,
      menus: filterMenusByPermissions(new Set(permissions)),
      dataScope,
      siteIds: user.siteScopes.map((item) => item.siteId),
      categoryIds: user.catScopes.map((item) => item.categoryId),
    };
  }

  /**
   * 获取 SSO 登录地址（本期 Mock 抛 503）。
   */
  async getSsoLoginUrl(): Promise<{ url: string }> {
    const url = await this.ssoAdapter.getLoginUrl();
    return { url };
  }

  /**
   * 校验并消费验证码。
   * @param captchaId 验证码标识
   * @param input 用户输入
   */
  private verifyCaptcha(captchaId: string, input: string): void {
    this.cleanupExpired();
    const item = this.captchaStore.get(captchaId);
    if (!item || item.expiresAt < Date.now()) {
      this.captchaStore.delete(captchaId);
      throw new BadRequestException('验证码已过期，请刷新');
    }
    this.captchaStore.delete(captchaId);
    if (item.text !== input.trim().toLowerCase()) {
      throw new BadRequestException('验证码错误');
    }
  }

  /** 清理过期验证码与黑名单 */
  private cleanupExpired(): void {
    const now = Date.now();
    this.captchaStore.forEach((item, key) => {
      if (item.expiresAt < now) this.captchaStore.delete(key);
    });
    this.refreshBlacklist.forEach((expiresAt, key) => {
      if (expiresAt < now) this.refreshBlacklist.delete(key);
    });
  }

  /**
   * 处理登录失败计数与锁定。
   * @param userId 用户 id
   * @param currentFailCount 当前失败次数
   */
  private async handleLoginFailure(userId: string, currentFailCount: number): Promise<void> {
    const failCount = currentFailCount + 1;
    const data: { failCount: number; lockedUntil?: Date | null; status?: string } = { failCount };
    if (failCount >= FAIL_LIMIT) {
      data.lockedUntil = new Date(Date.now() + LOCK_MINUTES * 60 * 1000);
      data.status = USER_STATUS.LOCKED;
    }
    await this.prisma.user.update({ where: { id: userId }, data });
  }

  /**
   * 签发 access + refresh 令牌。
   * @param userId 用户 id
   * @param username 用户名
   */
  private async issueTokens(userId: string, username: string) {
    const accessSeconds = this.parseDuration(this.config.get<string>('jwt.accessExpires'), 7200);
    const refreshSeconds = this.parseDuration(this.config.get<string>('jwt.refreshExpires'), 604800);
    const accessPayload: JwtPayload = { sub: userId, username, type: 'access' };
    const refreshPayload: JwtPayload = { sub: userId, username, type: 'refresh', jti: randomToken(16) };
    const accessToken = await this.jwt.signAsync(accessPayload, {
      secret: this.config.get<string>('jwt.accessSecret'),
      expiresIn: accessSeconds,
    });
    const refreshToken = await this.jwt.signAsync(refreshPayload, {
      secret: this.config.get<string>('jwt.refreshSecret'),
      expiresIn: refreshSeconds,
    });
    return { accessToken, refreshToken, expiresIn: accessSeconds };
  }

  /**
   * 校验 refresh token 并返回载荷。
   * @param token refresh token
   */
  private async verifyRefreshToken(token: string): Promise<JwtPayload & { exp?: number }> {
    try {
      const payload = await this.jwt.verifyAsync<JwtPayload & { exp?: number }>(token, {
        secret: this.config.get<string>('jwt.refreshSecret'),
      });
      if (payload.type !== 'refresh') throw new Error('类型错误');
      return payload;
    } catch {
      throw new UnauthorizedException('refreshToken 无效或已过期');
    }
  }

  /**
   * 把 `2h` / `7d` / `600` 转换为秒。
   * @param value 配置值
   * @param fallback 兜底秒数
   */
  private parseDuration(value: string | undefined, fallback: number): number {
    if (!value) return fallback;
    const match = /^(\d+)\s*([smhd])?$/i.exec(value.trim());
    if (!match) return fallback;
    const amount = Number.parseInt(match[1], 10);
    const unit = (match[2] ?? 's').toLowerCase();
    const factor = unit === 'd' ? 86400 : unit === 'h' ? 3600 : unit === 'm' ? 60 : 1;
    return amount * factor;
  }
}

/** 便于其它模块复用的当前用户类型别名 */
export type { AuthUser };
