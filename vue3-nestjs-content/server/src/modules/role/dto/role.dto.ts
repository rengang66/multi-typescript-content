import { IsArray, IsIn, IsOptional, IsString, Length } from 'class-validator';
import { DATA_SCOPE } from '../../../common/constants/status';

/** 新建角色 */
export class CreateRoleDto {
  @IsString()
  @Length(2, 32, { message: '角色名称长度需在 2-32 个字符之间' })
  name!: string;

  @IsString()
  @Length(2, 32, { message: '角色编码长度需在 2-32 个字符之间' })
  code!: string;

  @IsOptional()
  @IsIn(Object.values(DATA_SCOPE))
  dataScope?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsArray()
  permissionIds?: string[];
}

/** 更新角色 */
export class UpdateRoleDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsIn(Object.values(DATA_SCOPE))
  dataScope?: string;

  @IsOptional()
  @IsString()
  description?: string;
}

/** 分配权限 */
export class AssignPermissionsDto {
  @IsArray()
  permissionIds!: string[];
}
