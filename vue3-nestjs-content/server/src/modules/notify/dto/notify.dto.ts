import { IsOptional, IsString } from 'class-validator';

/** 站内信分页查询 */
export class QueryNotifyMessageDto {
  @IsOptional()
  @IsString()
  page?: string;

  @IsOptional()
  @IsString()
  pageSize?: string;
}
