import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsOptional, IsString, Length, Min } from 'class-validator';
import { MEDIA_TYPE } from '../../../common/constants/status';

/** 媒体列表查询 */
export class QueryMediaDto {
  @IsOptional()
  page?: string;

  @IsOptional()
  pageSize?: string;

  @IsOptional()
  @IsString()
  keyword?: string;

  @IsOptional()
  @IsIn(Object.values(MEDIA_TYPE))
  type?: string;

  @IsOptional()
  @IsString()
  folder?: string;
}

/** 更新媒体信息 */
export class UpdateMediaDto {
  @IsOptional()
  @IsString()
  @Length(1, 200, { message: '媒体名称长度需在 1-200 个字符之间' })
  name?: string;

  @IsOptional()
  @IsString()
  folder?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20, { message: '标签数量不能超过 20 个' })
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsString()
  copyright?: string;
}

/** 分片上传参数 */
export class UploadChunkDto {
  @IsString()
  @Length(1, 64, { message: '上传会话标识不合法' })
  uploadId!: string;

  @Type(() => Number)
  @IsInt({ message: '分片序号必须为整数' })
  @Min(0, { message: '分片序号不能小于 0' })
  index!: number;
}

/** 合并分片参数 */
export class MergeChunksDto {
  @IsString()
  @Length(1, 64, { message: '上传会话标识不合法' })
  uploadId!: string;

  @IsString()
  @Length(1, 200, { message: '文件名长度需在 1-200 个字符之间' })
  filename!: string;
}
