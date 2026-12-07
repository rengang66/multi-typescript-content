import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { COMMENT_STATUS } from '../../../common/constants/status';

/** 公开提交评论 */
export class CreateCommentDto {
  @IsString({ message: '内容 id 不能为空' })
  @MinLength(1, { message: '内容 id 不能为空' })
  contentId!: string;

  @IsString({ message: '评论内容不能为空' })
  @MinLength(1, { message: '评论内容不能为空' })
  @MaxLength(2000, { message: '评论内容不能超过 2000 字' })
  body!: string;

  @IsOptional()
  @IsString()
  parentId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50, { message: '昵称不能超过 50 字' })
  nickname?: string;
}

/** 评论分页查询 */
export class QueryCommentDto {
  @IsOptional()
  @IsString()
  page?: string;

  @IsOptional()
  @IsString()
  pageSize?: string;

  @IsOptional()
  @IsString()
  contentId?: string;

  @IsOptional()
  @IsIn(Object.values(COMMENT_STATUS), { message: '评论状态不合法' })
  status?: string;

  @IsOptional()
  @IsString()
  keyword?: string;
}

/** 更新评论状态 */
export class UpdateCommentStatusDto {
  @IsIn(Object.values(COMMENT_STATUS), { message: '评论状态不合法' })
  status!: string;
}

/** 管理员回复评论 */
export class ReplyCommentDto {
  @IsString({ message: '回复内容不能为空' })
  @MinLength(1, { message: '回复内容不能为空' })
  @MaxLength(2000, { message: '回复内容不能超过 2000 字' })
  body!: string;

  @IsOptional()
  @IsString()
  @MaxLength(50, { message: '昵称不能超过 50 字' })
  nickname?: string;

  @IsOptional()
  @IsIn([COMMENT_STATUS.APPROVED, COMMENT_STATUS.PENDING], { message: '回复状态仅支持 APPROVED/PENDING' })
  status?: string;
}

/** 公开举报评论 */
export class ReportCommentDto {
  @IsOptional()
  @IsString()
  @MaxLength(200, { message: '举报原因不能超过 200 字' })
  reason?: string;
}

/** 举报分页查询 */
export class QueryCommentReportDto {
  @IsOptional()
  @IsString()
  page?: string;

  @IsOptional()
  @IsString()
  pageSize?: string;

  @IsOptional()
  @IsIn(['PENDING', 'HANDLED', 'IGNORED'], { message: '举报状态不合法' })
  status?: string;
}

/** 处理举报 */
export class HandleCommentReportDto {
  @IsIn(['HANDLED', 'IGNORED'], { message: '举报状态仅支持 HANDLED/IGNORED' })
  status!: string;
}
