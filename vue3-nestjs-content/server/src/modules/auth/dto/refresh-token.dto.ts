import { IsString } from 'class-validator';

/** 刷新令牌参数 */
export class RefreshTokenDto {
  @IsString({ message: '缺少 refreshToken' })
  refreshToken!: string;
}
