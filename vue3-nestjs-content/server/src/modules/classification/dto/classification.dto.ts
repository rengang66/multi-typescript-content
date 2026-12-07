import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Length, Min } from 'class-validator';

/** 新建分类 */
export class CreateClassificationDto {
  @IsString()
  @Length(1, 32, { message: '分类名称长度需在 1-32 个字符之间' })
  name!: string;

  @IsOptional()
  @IsString()
  parentId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sort?: number;
}

/** 更新分类 */
export class UpdateClassificationDto {
  @IsOptional()
  @IsString()
  @Length(1, 32, { message: '分类名称长度需在 1-32 个字符之间' })
  name?: string;

  @IsOptional()
  @IsString()
  parentId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sort?: number;
}
