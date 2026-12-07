import { Body, Controller, Delete, Get, Param, Post, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SiteService } from './site.service';
import { CreateSiteDto, UpdateSiteDto } from './dto/site.dto';
import { Log, Perm } from '../../common/decorators';

/** 站点管理接口 */
@ApiTags('站点管理')
@Controller('sites')
export class SiteController {
  constructor(private readonly siteService: SiteService) {}

  /** 站点列表 */
  @Get()
  @Perm('site:view')
  @ApiOperation({ summary: '站点列表' })
  list() {
    return this.siteService.list();
  }

  /** 站点详情 */
  @Get(':id')
  @Perm('site:view')
  @ApiOperation({ summary: '站点详情' })
  detail(@Param('id') id: string) {
    return this.siteService.detail(id);
  }

  /** 新建站点 */
  @Post()
  @Perm('site:manage')
  @Log('site.create', 'site')
  @ApiOperation({ summary: '新建站点' })
  create(@Body() dto: CreateSiteDto) {
    return this.siteService.create(dto);
  }

  /** 更新站点 */
  @Put(':id')
  @Perm('site:manage')
  @Log('site.update', 'site')
  @ApiOperation({ summary: '更新站点' })
  update(@Param('id') id: string, @Body() dto: UpdateSiteDto) {
    return this.siteService.update(id, dto);
  }

  /** 删除站点 */
  @Delete(':id')
  @Perm('site:manage')
  @Log('site.delete', 'site')
  @ApiOperation({ summary: '删除站点' })
  remove(@Param('id') id: string) {
    return this.siteService.remove(id);
  }
}
