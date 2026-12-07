import { IsArray, IsBoolean, IsIn, IsInt, IsObject, IsOptional, IsString, Length } from 'class-validator';

/** 新建内容模型 */
export class CreateModelDto {
  @IsString()
  @Length(2, 32, { message: '模型名称长度需在 2-32 个字符之间' })
  name!: string;

  @IsString()
  @Length(2, 32, { message: '模型编码长度需在 2-32 个字符之间' })
  code!: string;

  @IsOptional()
  @IsString()
  description?: string;
}

/** 更新内容模型 */
export class UpdateModelDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;
}

/** 动态字段类型 */
export const FIELD_TYPES = [
  'text',
  'textarea',
  'richtext',
  'image',
  'video',
  'file',
  'date',
  'select',
  'relation',
  'number',
] as const;

/** 新建模型字段 */
export class CreateFieldDto {
  @IsString()
  @Length(1, 32)
  fieldKey!: string;

  @IsString()
  @Length(1, 32)
  label!: string;

  @IsIn(FIELD_TYPES as unknown as string[])
  type!: string;

  @IsOptional()
  @IsBoolean()
  required?: boolean;

  @IsOptional()
  @IsString()
  defaultValue?: string;

  @IsOptional()
  @IsObject()
  rules?: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  options?: string[];

  @IsOptional()
  @IsInt()
  sort?: number;
}

/** 更新模型字段 */
export class UpdateFieldDto {
  @IsOptional()
  @IsString()
  label?: string;

  @IsOptional()
  @IsIn(FIELD_TYPES as unknown as string[])
  type?: string;

  @IsOptional()
  @IsBoolean()
  required?: boolean;

  @IsOptional()
  @IsString()
  defaultValue?: string;

  @IsOptional()
  @IsObject()
  rules?: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  options?: string[];

  @IsOptional()
  @IsInt()
  sort?: number;
}
