import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { OpenApiService } from './open-api.service';

/**
 * 开放 API 守卫：校验 X-App-Key / X-Timestamp / X-Sign 与限流。
 */
@Injectable()
export class OpenApiGuard implements CanActivate {
  constructor(private readonly openApiService: OpenApiService) {}

  /** 校验签名、时间窗与限流 */
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const appKey = String(request.headers['x-app-key'] ?? '');
    const timestamp = String(request.headers['x-timestamp'] ?? '');
    const sign = String(request.headers['x-sign'] ?? '');
    if (!appKey || !timestamp || !sign) {
      throw new UnauthorizedException('缺少开放 API 签名头');
    }
    const app = await this.openApiService.verifyRequest(appKey, timestamp, sign);
    request.openApiApp = app;
    return true;
  }
}
