import { Body, Controller, Delete, Get, Param, Post, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ClassificationService } from './classification.service';
import { CreateClassificationDto, UpdateClassificationDto } from './dto/classification.dto';
import { Log, Perm } from '../../common/decorators';

/** 分类管理接口 */
@ApiTags('分类管理')
@Controller('classifications')
export class ClassificationController {
  constructor(private readonly classificationService: ClassificationService) {}

  /** 分类树 */
  @Get('tree')
  @Perm('classification:view')
  @ApiOperation({ summary: '分类树（含内容数量）' })
  tree() {
    return this.classificationService.tree();
  }

  /** 分类扁平列表 */
  @Get()
  @Perm('classification:view')
  @ApiOperation({ summary: '分类列表（扁平）' })
  list() {
    return this.classificationService.list();
  }

  /** 新建分类 */
  @Post()
  @Perm('classification:manage')
  @Log('classification.create', 'classification')
  @ApiOperation({ summary: '新建分类' })
  create(@Body() dto: CreateClassificationDto) {
    return this.classificationService.create(dto);
  }

  /** 更新分类 */
  @Put(':id')
  @Perm('classification:manage')
  @Log('classification.update', 'classification')
  @ApiOperation({ summary: '更新分类' })
  update(@Param('id') id: string, @Body() dto: UpdateClassificationDto) {
    return this.classificationService.update(id, dto);
  }

  /** 删除分类 */
  @Delete(':id')
  @Perm('classification:manage')
  @Log('classification.delete', 'classification')
  @ApiOperation({ summary: '删除分类（有子分类或内容时拒绝）' })
  remove(@Param('id') id: string) {
    return this.classificationService.remove(id);
  }
}
