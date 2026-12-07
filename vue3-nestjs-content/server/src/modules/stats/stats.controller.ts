import { Body, Controller, Get, Post, Query, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import dayjs from 'dayjs';
import { StatsService } from './stats.service';
import { RecordEventDto, StatsRangeDto } from './dto/stats.dto';
import { Perm, Public } from '../../common/decorators';

/** 统计分析接口 */
@ApiTags('统计分析')
@Controller('stats')
export class StatsController {
  constructor(private readonly statsService: StatsService) {}

  /** 生产统计 */
  @Get('production')
  @Perm('stats:view')
  @ApiOperation({ summary: '生产统计' })
  production(@Query() query: StatsRangeDto) {
    return this.statsService.production(query);
  }

  /** 质量统计 */
  @Get('quality')
  @Perm('stats:view')
  @ApiOperation({ summary: '质量统计' })
  quality(@Query() query: StatsRangeDto) {
    return this.statsService.quality(query);
  }

  /** 运营统计 */
  @Get('operation')
  @Perm('stats:view')
  @ApiOperation({ summary: '运营统计' })
  operation(@Query() query: StatsRangeDto) {
    return this.statsService.operation(query);
  }

  /** 效率统计 */
  @Get('efficiency')
  @Perm('stats:view')
  @ApiOperation({ summary: '效率统计' })
  efficiency(@Query() query: StatsRangeDto) {
    return this.statsService.efficiency(query);
  }

  /** 资源统计 */
  @Get('resources')
  @Perm('stats:view')
  @ApiOperation({ summary: '资源统计' })
  resources() {
    return this.statsService.resources();
  }

  /** 数据看板 */
  @Get('dashboard')
  @Perm('stats:view')
  @ApiOperation({ summary: '数据看板' })
  dashboard(@Query() query: StatsRangeDto) {
    return this.statsService.dashboard(query);
  }

  /** 导出统计报表（xlsx） */
  @Get('export')
  @Perm('stats:export')
  @ApiOperation({ summary: '导出统计报表' })
  async exportReport(@Query() query: StatsRangeDto, @Res() res: Response): Promise<void> {
    const buffer = await this.statsService.exportExcel(query);
    const filename = `stats-${dayjs().format('YYYYMMDDHHmmss')}.xlsx`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', String(buffer.length));
    res.end(buffer);
  }

  /** 运营埋点上报（开放接口） */
  @Post('events')
  @Public()
  @ApiOperation({ summary: '运营埋点上报' })
  recordEvent(@Body() dto: RecordEventDto) {
    return this.statsService.recordEvent(dto);
  }
}
