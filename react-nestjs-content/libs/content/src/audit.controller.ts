import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser, OperationLog, PERMISSIONS, RequirePermissions, zodPipe, type AuthUser } from '../../common/src';
import { AuditService } from './audit.service';
import { auditApproveSchema, auditFlowCreateSchema, auditRejectSchema } from './content.dto';

const taskListQuerySchema = z.object({ status: z.string().optional() });
const recordListQuerySchema = z.object({ contentId: z.string().optional() });

/**
 * 审核接口：流程配置、待办任务、通过与驳回。
 */
@Controller()
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  /** 审核流程列表 */
  @Get('audit-flows')
  @RequirePermissions(PERMISSIONS.auditView)
  async flows() {
    return this.audit.listFlows();
  }

  /**
   * 创建审核流程。
   * @param body 流程定义
   */
  @Post('audit-flows')
  @RequirePermissions(PERMISSIONS.auditFlowManage)
  @OperationLog('content:flow:create', 'AuditFlow')
  async createFlow(@Body(zodPipe(auditFlowCreateSchema)) body: z.infer<typeof auditFlowCreateSchema>) {
    return this.audit.createFlow(body);
  }

  /**
   * 待审核任务列表。
   * @param query 状态过滤
   */
  @Get('audit/tasks')
  @RequirePermissions(PERMISSIONS.auditView)
  async tasks(@Query(zodPipe(taskListQuerySchema)) query: z.infer<typeof taskListQuerySchema>) {
    return this.audit.listTasks(query.status ?? 'PENDING');
  }

  /**
   * 审核通过。
   * @param id 任务 id
   * @param body 意见
   * @param user 当前用户
   */
  @Post('audit/tasks/:id/approve')
  @RequirePermissions(PERMISSIONS.auditApprove)
  @OperationLog('content:audit:approve', 'AuditTask')
  async approve(
    @Param('id') id: string,
    @Body(zodPipe(auditApproveSchema)) body: z.infer<typeof auditApproveSchema>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.audit.approve(id, user, body.comment);
  }

  /**
   * 审核驳回。
   * @param id 任务 id
   * @param body 驳回意见
   * @param user 当前用户
   */
  @Post('audit/tasks/:id/reject')
  @RequirePermissions(PERMISSIONS.auditReject)
  @OperationLog('content:audit:reject', 'AuditTask')
  async reject(
    @Param('id') id: string,
    @Body(zodPipe(auditRejectSchema)) body: z.infer<typeof auditRejectSchema>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.audit.reject(id, user, body.comment);
  }

  /**
   * 审核记录。
   * @param query 内容 id 过滤
   */
  @Get('audit/records')
  @RequirePermissions(PERMISSIONS.auditView)
  async records(@Query(zodPipe(recordListQuerySchema)) query: z.infer<typeof recordListQuerySchema>) {
    return this.audit.listRecords(query.contentId);
  }
}
