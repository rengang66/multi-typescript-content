import { Controller, Get, Query } from '@nestjs/common';
import { z } from 'zod';
import { PERMISSIONS, RequirePermissions, zodPipe } from '../../common/src';
import { operationLogQuerySchema } from './auth.dto';
import { OperationLogService } from './operation-log.service';

/**
 * 操作日志查询接口。
 */
@Controller('operation-logs')
export class OperationLogController {
  constructor(private readonly logs: OperationLogService) {}

  /**
   * 分页查询操作日志。
   * @param query 过滤条件
   */
  @Get()
  @RequirePermissions(PERMISSIONS.logView)
  async list(@Query(zodPipe(operationLogQuerySchema)) query: z.infer<typeof operationLogQuerySchema>) {
    return this.logs.list(query);
  }
}
