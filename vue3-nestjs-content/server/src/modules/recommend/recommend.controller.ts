import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RecommendService } from './recommend.service';
import {
  CreateRecommendSlotDto,
  QueryRecommendSlotDto,
  ReplaceRecommendItemsDto,
  UpdateRecommendSlotDto,
} from './dto/recommend.dto';
import { Log, Perm } from '../../common/decorators';

/** 推荐位管理接口 */
@ApiTags('推荐位管理')
@Controller('recommend-slots')
export class RecommendController {
  constructor(private readonly recommendService: RecommendService) {}

  /** 推荐位列表 */
  @Get()
  @Perm('recommend:view')
  @ApiOperation({ summary: '推荐位列表' })
  list(@Query() query: QueryRecommendSlotDto) {
    return this.recommendService.list(query);
  }

  /** 推荐位详情 */
  @Get(':id')
  @Perm('recommend:view')
  @ApiOperation({ summary: '推荐位详情' })
  detail(@Param('id') id: string) {
    return this.recommendService.detail(id);
  }

  /** 推荐位预览 */
  @Get(':id/preview')
  @Perm('recommend:view')
  @ApiOperation({ summary: '推荐位预览（按生效窗口与填充方式）' })
  preview(@Param('id') id: string) {
    return this.recommendService.preview(id);
  }

  /** 新建推荐位 */
  @Post()
  @Perm('recommend:manage')
  @Log('recommend.create', 'recommend')
  @ApiOperation({ summary: '新建推荐位' })
  create(@Body() dto: CreateRecommendSlotDto) {
    return this.recommendService.create(dto);
  }

  /** 更新推荐位 */
  @Put(':id')
  @Perm('recommend:manage')
  @Log('recommend.update', 'recommend')
  @ApiOperation({ summary: '更新推荐位' })
  update(@Param('id') id: string, @Body() dto: UpdateRecommendSlotDto) {
    return this.recommendService.update(id, dto);
  }

  /** 删除推荐位 */
  @Delete(':id')
  @Perm('recommend:manage')
  @Log('recommend.delete', 'recommend')
  @ApiOperation({ summary: '删除推荐位' })
  remove(@Param('id') id: string) {
    return this.recommendService.remove(id);
  }

  /** 全量替换推荐位条目 */
  @Post(':id/items')
  @Perm('recommend:manage')
  @Log('recommend.items', 'recommend')
  @ApiOperation({ summary: '全量替换推荐位条目（按顺序排序）' })
  replaceItems(@Param('id') id: string, @Body() dto: ReplaceRecommendItemsDto) {
    return this.recommendService.replaceItems(id, dto.contentIds);
  }
}
