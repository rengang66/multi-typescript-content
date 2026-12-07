import { IsIn, IsInt, IsISO8601, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';

/** 统计时间范围（start/end 为 ISO 字符串，缺省为近 30 天） */
export class StatsRangeDto {
  @IsOptional()
  @IsISO8601({}, { message: '开始时间格式不正确' })
  start?: string;

  @IsOptional()
  @IsISO8601({}, { message: '结束时间格式不正确' })
  end?: string;
}

/** 运营埋点事件类型 */
export const METRIC_EVENT_TYPE = {
  VIEW: 'view',
  LIKE: 'like',
  COMMENT: 'comment',
  SHARE: 'share',
} as const;
export type MetricEventType = (typeof METRIC_EVENT_TYPE)[keyof typeof METRIC_EVENT_TYPE];

/** 埋点上报入参 */
export class RecordEventDto {
  @IsString({ message: '内容 id 不能为空' })
  @IsNotEmpty({ message: '内容 id 不能为空' })
  contentId!: string;

  @IsIn(Object.values(METRIC_EVENT_TYPE), { message: '事件类型仅支持 view/like/comment/share' })
  type!: MetricEventType;

  @IsOptional()
  @IsInt({ message: '事件数量必须为整数' })
  @Min(1, { message: '事件数量必须大于 0' })
  count?: number;
}
