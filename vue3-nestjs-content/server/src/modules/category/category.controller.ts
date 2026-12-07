import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CategoryService } from './category.service';
import { CreateCategoryDto, MoveCategoryDto, UpdateCategoryDto } from './dto/category.dto';
import { Log, Perm } from '../../common/decorators';

/** 栏目管理接口 */
@ApiTags('栏目管理')
@Controller('categories')
export class CategoryController {
  constructor(private readonly categoryService: CategoryService) {}

  /** 栏目树 */
  @Get('tree')
  @Perm('category:view')
  @ApiOperation({ summary: '栏目树（可选 siteId）' })
  tree(@Query('siteId') siteId?: string) {
    return this.categoryService.tree(siteId);
  }

  /** 新建栏目 */
  @Post()
  @Perm('category:manage')
  @Log('category.create', 'category')
  @ApiOperation({ summary: '新建栏目' })
  create(@Body() dto: CreateCategoryDto) {
    return this.categoryService.create(dto);
  }

  /** 更新栏目 */
  @Put(':id')
  @Perm('category:manage')
  @Log('category.update', 'category')
  @ApiOperation({ summary: '更新栏目' })
  update(@Param('id') id: string, @Body() dto: UpdateCategoryDto) {
    return this.categoryService.update(id, dto);
  }

  /** 移动栏目 */
  @Put(':id/move')
  @Perm('category:manage')
  @Log('category.move', 'category')
  @ApiOperation({ summary: '移动栏目' })
  move(@Param('id') id: string, @Body() dto: MoveCategoryDto) {
    return this.categoryService.move(id, dto);
  }

  /** 删除栏目 */
  @Delete(':id')
  @Perm('category:manage')
  @Log('category.delete', 'category')
  @ApiOperation({ summary: '删除栏目' })
  remove(@Param('id') id: string) {
    return this.categoryService.remove(id);
  }
}
