import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsIn, IsObject, IsOptional, IsString } from 'class-validator';
import { PUBLISH_MODE } from '../../../common/constants/status';

/** 发布参数 */
export class PublishDto {
  @IsString()
  contentId!: string;

  @IsOptional()
  @IsArray()
  channels?: string[];

  @IsOptional()
  @IsIn(Object.values(PUBLISH_MODE))
  mode?: string;

  @IsOptional()
  @IsString()
  scheduledAt?: string;
}

/** 发布记录查询 */
export class QueryPublishRecordDto {
  @IsOptional()
  page?: string;

  @IsOptional()
  pageSize?: string;

  @IsOptional()
  @IsString()
  contentId?: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  channel?: string;

  @IsOptional()
  @IsString()
  keyword?: string;
}

/** 渠道配置更新 */
export class UpdateChannelDto {
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsObject()
  @Type(() => Object)
  config?: Record<string, unknown>;
}
