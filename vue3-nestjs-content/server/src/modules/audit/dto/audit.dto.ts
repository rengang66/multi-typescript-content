import { Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { AUDIT_MODE, AUDIT_SCOPE } from '../../../common/constants/status';

/** 审核节点 */
export class AuditFlowNodeDto {
  @IsString()
  node!: string;

  @IsOptional()
  @IsString()
  name?: string;

  @IsIn(Object.values(AUDIT_MODE))
  mode!: string;

  @IsArray()
  approvers!: string[];

  @IsOptional()
  @IsInt()
  timeoutHours?: number;
}

/** 新建/更新审核流程 */
export class CreateAuditFlowDto {
  @IsString()
  name!: string;

  @IsIn(Object.values(AUDIT_SCOPE))
  scopeType!: string;

  @IsOptional()
  @IsString()
  scopeId?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AuditFlowNodeDto)
  nodes!: AuditFlowNodeDto[];
}

/** 更新审核流程 */
export class UpdateAuditFlowDto extends CreateAuditFlowDto {}

/** 审核动作 */
export class AuditActionDto {
  @IsOptional()
  @IsString()
  comment?: string;
}

/** 待审核查询 */
export class QueryPendingAuditDto {
  @IsOptional()
  page?: string;

  @IsOptional()
  pageSize?: string;

  @IsOptional()
  @IsString()
  keyword?: string;
}
