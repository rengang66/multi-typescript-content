import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { FILL_MODE } from '../../../common/constants/status';

/** 推荐位规则条件（fillMode=RULE 时生效） */
export class RecommendRuleDto {
  @IsOptional()
  @IsString()
  categoryId?: string;

  @IsOptional()
  @IsString()
  tagId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}

/** 推荐位列表查询 */
export class QueryRecommendSlotDto {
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
}

/** 新建推荐位 */
export class CreateRecommendSlotDto {
  @IsString()
  @Length(1, 64, { message: '推荐位名称长度需在 1-64 个字符之间' })
  name!: string;

  @IsString()
  siteId!: string;

  @IsString()
  @Length(1, 64, { message: '展示位置长度需在 1-64 个字符之间' })
  position!: string;

  @IsOptional()
  @IsString()
  size?: string;

  @IsOptional()
  @IsString()
  style?: string;

  @IsOptional()
  @IsIn(Object.values(FILL_MODE))
  fillMode?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => RecommendRuleDto)
  rule?: RecommendRuleDto;

  @IsOptional()
  @IsString()
  startAt?: string;

  @IsOptional()
  @IsString()
  endAt?: string;
}

/** 更新推荐位 */
export class UpdateRecommendSlotDto {
  @IsOptional()
  @IsString()
  @Length(1, 64, { message: '推荐位名称长度需在 1-64 个字符之间' })
  name?: string;

  @IsOptional()
  @IsString()
  siteId?: string;

  @IsOptional()
  @IsString()
  @Length(1, 64, { message: '展示位置长度需在 1-64 个字符之间' })
  position?: string;

  @IsOptional()
  @IsString()
  size?: string;

  @IsOptional()
  @IsString()
  style?: string;

  @IsOptional()
  @IsIn(Object.values(FILL_MODE))
  fillMode?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => RecommendRuleDto)
  rule?: RecommendRuleDto;

  @IsOptional()
  @IsString()
  startAt?: string;

  @IsOptional()
  @IsString()
  endAt?: string;
}

/** 全量替换推荐位条目 */
export class ReplaceRecommendItemsDto {
  @IsArray()
  @ArrayMaxSize(200, { message: '单个推荐位最多 200 条内容' })
  @IsString({ each: true })
  contentIds!: string[];
}
