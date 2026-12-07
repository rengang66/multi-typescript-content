import { IsIn, IsOptional, IsString, Length } from 'class-validator';
import { COMMON_STATUS } from '../../../common/constants/status';

/** 新建站点 */
export class CreateSiteDto {
  @IsString()
  @Length(2, 32, { message: '站点名称长度需在 2-32 个字符之间' })
  name!: string;

  @IsString()
  @Length(2, 32, { message: '站点编码长度需在 2-32 个字符之间' })
  code!: string;

  @IsOptional()
  @IsString()
  domain?: string;

  @IsOptional()
  @IsIn(Object.values(COMMON_STATUS))
  status?: string;
}

/** 更新站点 */
export class UpdateSiteDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  domain?: string;

  @IsOptional()
  @IsIn(Object.values(COMMON_STATUS))
  status?: string;
}
