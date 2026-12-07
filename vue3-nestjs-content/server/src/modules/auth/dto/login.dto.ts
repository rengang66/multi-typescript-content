import { IsString, Length } from 'class-validator';

/** 登录参数 */
export class LoginDto {
  @IsString()
  @Length(3, 32, { message: '用户名长度需在 3-32 个字符之间' })
  username!: string;

  @IsString()
  @Length(6, 64, { message: '密码长度需在 6-64 个字符之间' })
  password!: string;

  @IsString({ message: '缺少验证码标识' })
  captchaId!: string;

  @IsString({ message: '缺少验证码' })
  captcha!: string;
}
