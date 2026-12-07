import { Controller, Get, Query, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import * as ExcelJS from 'exceljs';
import { OperationLogService, QueryLogInput } from './operation-log.service';
import { Perm } from '../../common/decorators';

/** 操作日志接口 */
@ApiTags('操作日志')
@Controller('operation-logs')
export class OperationLogController {
  constructor(private readonly logService: OperationLogService) {}

  /** 分页查询日志 */
  @Get()
  @Perm('log:view')
  @ApiOperation({ summary: '分页查询操作日志' })
  list(@Query() query: QueryLogInput) {
    return this.logService.list(query);
  }

  /** 导出日志为 Excel */
  @Get('export')
  @Perm('log:export')
  @ApiOperation({ summary: '导出操作日志' })
  async export(@Query() query: QueryLogInput, @Res() res: Response) {
    const rows = await this.logService.findForExport(query);
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('操作日志');
    sheet.columns = [
      { header: '时间', key: 'createdAt', width: 22 },
      { header: '用户', key: 'username', width: 16 },
      { header: 'IP', key: 'ip', width: 18 },
      { header: '动作', key: 'action', width: 22 },
      { header: '对象', key: 'target', width: 30 },
    ];
    rows.forEach((row) => {
      sheet.addRow({
        createdAt: row.createdAt.toISOString(),
        username: row.username ?? '',
        ip: row.ip ?? '',
        action: row.action,
        target: row.target ?? '',
      });
    });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="operation-logs-${Date.now()}.xlsx"`);
    await workbook.xlsx.write(res);
    res.end();
  }
}
