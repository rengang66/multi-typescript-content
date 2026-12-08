import { Controller, Get, Query } from '@nestjs/common';
import { PERMISSIONS, RequirePermissions } from '../../common/src';
import { ScheduledJobService } from '../../config/src';

/**
 * 定时任务查询接口（只读，任务由业务模块入队）。
 */
@Controller('scheduled-jobs')
export class ScheduledJobController {
  constructor(private readonly jobs: ScheduledJobService) {}

  /**
   * 任务列表。
   * @param status 状态过滤
   */
  @Get()
  @RequirePermissions(PERMISSIONS.configView)
  async list(@Query('status') status?: string) {
    return this.jobs.list(status);
  }
}
