import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { TagService } from './tag.service';
import { CreateTagDto, MergeTagDto, QueryTagDto, UpdateTagDto } from './dto/tag.dto';
import { Log, Perm } from '../../common/decorators';

/** 标签管理接口 */
@ApiTags('标签管理')
@Controller('tags')
export class TagController {
  constructor(private readonly tagService: TagService) {}

  /** 标签列表 */
  @Get()
  @Perm('tag:view')
  @ApiOperation({ summary: '标签列表（含使用次数）' })
  list(@Query() query: QueryTagDto) {
    return this.tagService.list(query);
  }

  /** 标签使用统计 */
  @Get('stats')
  @Perm('tag:view')
  @ApiOperation({ summary: '标签使用统计（按使用次数倒序）' })
  stats() {
    return this.tagService.stats();
  }

  /** 新建标签 */
  @Post()
  @Perm('tag:manage')
  @Log('tag.create', 'tag')
  @ApiOperation({ summary: '新建标签' })
  create(@Body() dto: CreateTagDto) {
    return this.tagService.create(dto);
  }

  /** 合并标签 */
  @Post('merge')
  @Perm('tag:manage')
  @Log('tag.merge', 'tag')
  @ApiOperation({ summary: '合并标签' })
  merge(@Body() dto: MergeTagDto) {
    return this.tagService.merge(dto);
  }

  /** 更新标签 */
  @Put(':id')
  @Perm('tag:manage')
  @Log('tag.update', 'tag')
  @ApiOperation({ summary: '更新标签' })
  update(@Param('id') id: string, @Body() dto: UpdateTagDto) {
    return this.tagService.update(id, dto);
  }

  /** 删除标签 */
  @Delete(':id')
  @Perm('tag:manage')
  @Log('tag.delete', 'tag')
  @ApiOperation({ summary: '删除标签' })
  remove(@Param('id') id: string) {
    return this.tagService.remove(id);
  }
}
