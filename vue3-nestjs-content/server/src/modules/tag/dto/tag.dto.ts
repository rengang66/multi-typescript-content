import { ArrayMinSize, IsArray, IsOptional, IsString, Length } from 'class-validator';

/** 标签列表查询 */
export class QueryTagDto {
  @IsOptional()
  page?: string;

  @IsOptional()
  pageSize?: string;

  @IsOptional()
  @IsString()
  keyword?: string;
}

/** 新建标签 */
export class CreateTagDto {
  @IsString()
  @Length(1, 32, { message: '标签名称长度需在 1-32 个字符之间' })
  name!: string;
}

/** 更新标签 */
export class UpdateTagDto {
  @IsOptional()
  @IsString()
  @Length(1, 32, { message: '标签名称长度需在 1-32 个字符之间' })
  name?: string;
}

/** 合并标签：把源标签的内容关联迁移到目标标签 */
export class MergeTagDto {
  @IsString()
  targetTagId!: string;

  @IsArray()
  @ArrayMinSize(1, { message: '至少选择一个源标签' })
  @IsString({ each: true })
  sourceTagIds!: string[];
}
