import { Controller, Get, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { VersionService } from './version.service';
import { CurrentUser, Log, Perm } from '../../common/decorators';
import { AuthUser } from '../../common/types';

/** 版本管理接口 */
@ApiTags('版本管理')
@Controller('contents')
export class VersionController {
  constructor(private readonly versionService: VersionService) {}

  /** 版本列表 */
  @Get(':id/versions')
  @Perm('content:version')
  @ApiOperation({ summary: '内容版本列表' })
  list(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.versionService.list(id, user);
  }

  /** 版本差异 */
  @Get(':id/versions/diff')
  @Perm('content:version')
  @ApiOperation({ summary: '对比两个版本' })
  diff(
    @Param('id') id: string,
    @Query('from', ParseIntPipe) from: number,
    @Query('to', ParseIntPipe) to: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.versionService.diff(id, from, to, user);
  }

  /** 回滚到指定版本 */
  @Post(':id/versions/:version/rollback')
  @Perm('content:version')
  @Log('content.rollback', 'content')
  @ApiOperation({ summary: '回滚到指定版本' })
  rollback(
    @Param('id') id: string,
    @Param('version', ParseIntPipe) version: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.versionService.rollback(id, version, user);
  }
}
