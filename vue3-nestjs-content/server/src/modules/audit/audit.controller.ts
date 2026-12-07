import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditService } from './audit.service';
import {
  AuditActionDto,
  CreateAuditFlowDto,
  QueryPendingAuditDto,
  UpdateAuditFlowDto,
} from './dto/audit.dto';
import { CurrentUser, Log, Perm } from '../../common/decorators';
import { AuthUser } from '../../common/types';

/** 审核接口 */
@ApiTags('内容审核')
@Controller()
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  /** 待审核列表 */
  @Get('audits/pending')
  @Perm('audit:view')
  @ApiOperation({ summary: '待审核内容列表' })
  pending(@Query() query: QueryPendingAuditDto, @CurrentUser() user: AuthUser) {
    return this.auditService.pending(query, user);
  }

  /** 审核通过 */
  @Post('audits/:contentId/pass')
  @Perm('audit:pass')
  @Log('audit.pass', 'content')
  @ApiOperation({ summary: '审核通过' })
  pass(@Param('contentId') contentId: string, @Body() dto: AuditActionDto, @CurrentUser() user: AuthUser) {
    return this.auditService.pass(contentId, user, dto);
  }

  /** 审核驳回 */
  @Post('audits/:contentId/reject')
  @Perm('audit:reject')
  @Log('audit.reject', 'content')
  @ApiOperation({ summary: '审核驳回' })
  reject(@Param('contentId') contentId: string, @Body() dto: AuditActionDto, @CurrentUser() user: AuthUser) {
    return this.auditService.reject(contentId, user, dto);
  }

  /** 审核记录 */
  @Get('audits/:contentId/records')
  @Perm('audit:view')
  @ApiOperation({ summary: '审核记录与任务历史' })
  records(@Param('contentId') contentId: string, @CurrentUser() user: AuthUser) {
    return this.auditService.records(contentId, user);
  }

  /** 审核流程列表 */
  @Get('audit-flows')
  @Perm('audit-flow:manage')
  @ApiOperation({ summary: '审核流程列表' })
  listFlows() {
    return this.auditService.listFlows();
  }

  /** 新建审核流程 */
  @Post('audit-flows')
  @Perm('audit-flow:manage')
  @Log('auditFlow.create', 'audit-flow')
  @ApiOperation({ summary: '新建审核流程' })
  createFlow(@Body() dto: CreateAuditFlowDto) {
    return this.auditService.createFlow(dto);
  }

  /** 更新审核流程 */
  @Put('audit-flows/:id')
  @Perm('audit-flow:manage')
  @Log('auditFlow.update', 'audit-flow')
  @ApiOperation({ summary: '更新审核流程' })
  updateFlow(@Param('id') id: string, @Body() dto: UpdateAuditFlowDto) {
    return this.auditService.updateFlow(id, dto);
  }

  /** 删除审核流程 */
  @Delete('audit-flows/:id')
  @Perm('audit-flow:manage')
  @Log('auditFlow.delete', 'audit-flow')
  @ApiOperation({ summary: '删除审核流程' })
  removeFlow(@Param('id') id: string) {
    return this.auditService.removeFlow(id);
  }
}
