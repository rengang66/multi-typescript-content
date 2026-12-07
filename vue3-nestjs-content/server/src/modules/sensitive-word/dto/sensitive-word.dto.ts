import { IsArray, IsIn, IsOptional, IsString } from 'class-validator';
import { SENSITIVE_LEVEL } from '../../../common/constants/status';

/** 查询敏感词 */
export class QuerySensitiveWordDto {
  @IsOptional()
  page?: string;

  @IsOptional()
  pageSize?: string;

  @IsOptional()
  @IsString()
  keyword?: string;

  @IsOptional()
  @IsString()
  level?: string;
}

/** 新建敏感词 */
export class CreateSensitiveWordDto {
  @IsString({ message: '敏感词不能为空' })
  word!: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsIn(Object.values(SENSITIVE_LEVEL))
  level?: string;
}

/** 更新敏感词 */
export class UpdateSensitiveWordDto {
  @IsOptional()
  @IsString()
  word?: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsIn(Object.values(SENSITIVE_LEVEL))
  level?: string;
}

/** 批量导入敏感词 */
export class ImportSensitiveWordsDto {
  @IsArray()
  words!: string[];

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsIn(Object.values(SENSITIVE_LEVEL))
  level?: string;
}

/** 敏感词检查 */
export class CheckSensitiveDto {
  @IsString()
  text!: string;
}
