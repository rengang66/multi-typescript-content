import { Body, Controller, Delete, Get, Param, Post, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ContentModelService } from './content-model.service';
import { CreateFieldDto, CreateModelDto, UpdateFieldDto, UpdateModelDto } from './dto/content-model.dto';
import { Log, Perm } from '../../common/decorators';

/** 内容模型与动态字段接口 */
@ApiTags('内容模型')
@Controller('content-models')
export class ContentModelController {
  constructor(private readonly modelService: ContentModelService) {}

  /** 模型列表 */
  @Get()
  @Perm('content:view')
  @ApiOperation({ summary: '内容模型列表' })
  list() {
    return this.modelService.list();
  }

  /** 模型详情 */
  @Get(':id')
  @Perm('content:view')
  @ApiOperation({ summary: '内容模型详情' })
  detail(@Param('id') id: string) {
    return this.modelService.detail(id);
  }

  /** 新建模型 */
  @Post()
  @Perm('content:update')
  @Log('model.create', 'content-model')
  @ApiOperation({ summary: '新建内容模型' })
  create(@Body() dto: CreateModelDto) {
    return this.modelService.create(dto);
  }

  /** 更新模型 */
  @Put(':id')
  @Perm('content:update')
  @Log('model.update', 'content-model')
  @ApiOperation({ summary: '更新内容模型' })
  update(@Param('id') id: string, @Body() dto: UpdateModelDto) {
    return this.modelService.update(id, dto);
  }

  /** 删除模型 */
  @Delete(':id')
  @Perm('content:update')
  @Log('model.delete', 'content-model')
  @ApiOperation({ summary: '删除内容模型' })
  remove(@Param('id') id: string) {
    return this.modelService.remove(id);
  }

  /** 新增字段 */
  @Post(':id/fields')
  @Perm('content:update')
  @Log('model.addField', 'content-model')
  @ApiOperation({ summary: '新增模型字段' })
  addField(@Param('id') id: string, @Body() dto: CreateFieldDto) {
    return this.modelService.addField(id, dto);
  }

  /** 更新字段 */
  @Put(':id/fields/:fieldId')
  @Perm('content:update')
  @Log('model.updateField', 'content-model')
  @ApiOperation({ summary: '更新模型字段' })
  updateField(@Param('id') id: string, @Param('fieldId') fieldId: string, @Body() dto: UpdateFieldDto) {
    return this.modelService.updateField(id, fieldId, dto);
  }

  /** 删除字段 */
  @Delete(':id/fields/:fieldId')
  @Perm('content:update')
  @Log('model.removeField', 'content-model')
  @ApiOperation({ summary: '删除模型字段' })
  removeField(@Param('id') id: string, @Param('fieldId') fieldId: string) {
    return this.modelService.removeField(id, fieldId);
  }
}
