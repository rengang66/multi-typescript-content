import { Body, Controller, Get, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SystemConfigService } from './system-config.service';
import { QuerySystemConfigDto, UpdateSystemConfigsDto } from './dto/config.dto';
import { Log, Perm } from '../../common/decorators';

/** 系统配置接口 */
@ApiTags('系统配置')
@Controller('configs')
export class ConfigController {
  constructor(private readonly systemConfigService: SystemConfigService) {}

  /** 配置列表（可按分组过滤，加密值脱敏） */
  @Get()
  @Perm('config:view')
  @ApiOperation({ summary: '系统配置列表' })
  list(@Query() query: QuerySystemConfigDto) {
    return this.systemConfigService.list(query.group);
  }

  /** 批量更新配置 */
  @Put()
  @Perm('config:manage')
  @Log('config.update', 'system-config')
  @ApiOperation({ summary: '批量更新系统配置' })
  update(@Body() dto: UpdateSystemConfigsDto) {
    return this.systemConfigService.updateMany(dto.items);
  }
}
