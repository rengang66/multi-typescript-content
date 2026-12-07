import { IsArray, IsEmail, IsIn, IsOptional, IsString, Length, MinLength } from 'class-validator';
import { USER_STATUS } from '../../../common/constants/status';

/** 用户查询参数 */
export class QueryUserDto {
  @IsOptional()
  page?: string;

  @IsOptional()
  pageSize?: string;

  @IsOptional()
  @IsString()
  keyword?: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  roleId?: string;
}

/** 新建用户 */
export class CreateUserDto {
  @IsString()
  @Length(3, 32, { message: '用户名长度需在 3-32 个字符之间' })
  username!: string;

  @IsString()
  @MinLength(6, { message: '密码至少 6 位' })
  password!: string;

  @IsOptional()
  @IsString()
  nickname?: string;

  @IsOptional()
  @IsEmail({}, { message: '邮箱格式不正确' })
  email?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsIn(Object.values(USER_STATUS))
  status?: string;

  @IsOptional()
  @IsArray()
  roleIds?: string[];
}

/** 更新用户 */
export class UpdateUserDto {
  @IsOptional()
  @IsString()
  nickname?: string;

  @IsOptional()
  @IsEmail({}, { message: '邮箱格式不正确' })
  email?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsIn(Object.values(USER_STATUS))
  status?: string;

  @IsOptional()
  @IsArray()
  roleIds?: string[];
}

/** 分配角色 */
export class AssignRolesDto {
  @IsArray()
  roleIds!: string[];
}

/** 重置密码 */
export class ResetPasswordDto {
  @IsString()
  @MinLength(6, { message: '密码至少 6 位' })
  password!: string;
}
