import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsDefined, IsNotEmpty, IsOptional, IsString, ValidateNested } from 'class-validator';

/** 配置列表查询 */
export class QuerySystemConfigDto {
  @IsOptional()
  @IsString()
  group?: string;
}

/** 单个配置项更新入参 */
export class SystemConfigItemDto {
  @IsString({ message: '配置键不能为空' })
  @IsNotEmpty({ message: '配置键不能为空' })
  key!: string;

  @IsDefined({ message: '配置值不能为空' })
  value!: string | number | boolean;

  @IsOptional()
  @IsString()
  group?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsBoolean()
  encrypted?: boolean;
}

/** 批量更新配置 */
export class UpdateSystemConfigsDto {
  @IsArray({ message: 'items 必须为数组' })
  @ValidateNested({ each: true })
  @Type(() => SystemConfigItemDto)
  items!: SystemConfigItemDto[];
}
