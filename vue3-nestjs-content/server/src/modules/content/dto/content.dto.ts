import { PartialType } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsIn, IsInt, IsObject, IsOptional, IsString, Length } from 'class-validator';
import { BODY_FORMAT, PUBLISH_MODE } from '../../../common/constants/status';

/** 内容列表查询 */
export class QueryContentDto {
  @IsOptional()
  page?: string;

  @IsOptional()
  pageSize?: string;

  @IsOptional()
  @IsString()
  keyword?: string;

  @IsOptional()
  @IsString()
  siteId?: string;

  @IsOptional()
  @IsString()
  categoryId?: string;

  @IsOptional()
  @IsString()
  modelId?: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  start?: string;

  @IsOptional()
  @IsString()
  end?: string;
}

/** 新建内容 */
export class CreateContentDto {
  @IsOptional()
  @IsString()
  siteId?: string;

  @IsString({ message: '栏目不能为空' })
  categoryId!: string;

  @IsOptional()
  @IsString()
  modelId?: string;

  @IsString({ message: '标题不能为空' })
  @Length(1, 200, { message: '标题长度需在 1-200 个字符之间' })
  title!: string;

  @IsOptional()
  @IsString()
  subtitle?: string;

  @IsOptional()
  @IsString()
  summary?: string;

  @IsOptional()
  @IsString()
  coverUrl?: string;

  @IsOptional()
  @IsString()
  body?: string;

  @IsOptional()
  @IsIn(Object.values(BODY_FORMAT))
  bodyFormat?: string;

  @IsOptional()
  @IsString()
  author?: string;

  @IsOptional()
  @IsString()
  source?: string;

  @IsOptional()
  @IsString()
  keywords?: string;

  @IsOptional()
  @IsString()
  seoTitle?: string;

  @IsOptional()
  @IsString()
  seoKeywords?: string;

  @IsOptional()
  @IsString()
  seoDescription?: string;

  @IsOptional()
  @IsString()
  urlAlias?: string;

  @IsOptional()
  @IsBoolean()
  originalFlag?: boolean;

  @IsOptional()
  @IsInt()
  weight?: number;

  @IsOptional()
  @IsBoolean()
  topFlag?: boolean;

  @IsOptional()
  @IsBoolean()
  recommendFlag?: boolean;

  @IsOptional()
  @IsObject()
  extFields?: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  tagIds?: string[];

  @IsOptional()
  @IsArray()
  classificationIds?: string[];

  @IsOptional()
  @IsIn(Object.values(PUBLISH_MODE))
  publishMode?: string;

  @IsOptional()
  @IsString()
  scheduledAt?: string;
}

/** 更新内容 */
export class UpdateContentDto extends PartialType(CreateContentDto) {}

/** 自动保存（不写版本、不改状态） */
export class AutosaveContentDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  summary?: string;

  @IsOptional()
  @IsString()
  body?: string;

  @IsOptional()
  @IsObject()
  extFields?: Record<string, unknown>;
}

/** 批量操作 */
export class BatchContentDto {
  @IsIn(['DELETE', 'SUBMIT', 'ARCHIVE', 'OFFLINE'])
  action!: string;

  @IsArray()
  ids!: string[];
}

/** 敏感词检查 */
export class CheckSensitiveDto {
  @IsString()
  text!: string;
}
