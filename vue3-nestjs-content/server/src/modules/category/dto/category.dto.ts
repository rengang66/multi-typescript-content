import { IsIn, IsInt, IsOptional, IsString } from 'class-validator';
import { COMMON_STATUS, SORT_RULE } from '../../../common/constants/status';

/** 新建栏目 */
export class CreateCategoryDto {
  @IsString()
  siteId!: string;

  @IsOptional()
  @IsString()
  parentId?: string | null;

  @IsString({ message: '栏目名称不能为空' })
  name!: string;

  @IsOptional()
  @IsString()
  url?: string;

  @IsOptional()
  @IsString()
  template?: string;

  @IsOptional()
  @IsString()
  modelId?: string;

  @IsOptional()
  @IsIn(Object.values(SORT_RULE))
  sortRule?: string;

  @IsOptional()
  @IsInt()
  sort?: number;
}

/** 更新栏目 */
export class UpdateCategoryDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  url?: string;

  @IsOptional()
  @IsString()
  template?: string;

  @IsOptional()
  @IsString()
  modelId?: string | null;

  @IsOptional()
  @IsIn(Object.values(SORT_RULE))
  sortRule?: string;

  @IsOptional()
  @IsInt()
  sort?: number;

  @IsOptional()
  @IsIn(Object.values(COMMON_STATUS))
  status?: string;
}

/** 栏目移动 */
export class MoveCategoryDto {
  @IsOptional()
  @IsString()
  parentId?: string | null;

  @IsOptional()
  @IsInt()
  sort?: number;
}
