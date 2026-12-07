import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SensitiveWordService } from './sensitive-word.service';
import {
  CheckSensitiveDto,
  CreateSensitiveWordDto,
  ImportSensitiveWordsDto,
  QuerySensitiveWordDto,
  UpdateSensitiveWordDto,
} from './dto/sensitive-word.dto';
import { Log, Perm } from '../../common/decorators';

/** 敏感词接口 */
@ApiTags('敏感词')
@Controller('sensitive-words')
export class SensitiveWordController {
  constructor(private readonly sensitiveWordService: SensitiveWordService) {}

  /** 分页查询词库 */
  @Get()
  @Perm('sensitive:view')
  @ApiOperation({ summary: '敏感词列表' })
  list(@Query() query: QuerySensitiveWordDto) {
    return this.sensitiveWordService.list(query);
  }

  /** 新建敏感词 */
  @Post()
  @Perm('sensitive:manage')
  @Log('sensitive.create', 'sensitive-word')
  @ApiOperation({ summary: '新建敏感词' })
  create(@Body() dto: CreateSensitiveWordDto) {
    return this.sensitiveWordService.create(dto);
  }

  /** 批量导入 */
  @Post('import')
  @Perm('sensitive:manage')
  @Log('sensitive.import', 'sensitive-word')
  @ApiOperation({ summary: '批量导入敏感词' })
  import(@Body() dto: ImportSensitiveWordsDto) {
    return this.sensitiveWordService.import(dto);
  }

  /** 检查文本中的敏感词 */
  @Post('check')
  @Perm('sensitive:view')
  @ApiOperation({ summary: '检查文本敏感词' })
  check(@Body() dto: CheckSensitiveDto) {
    return this.sensitiveWordService.check(dto.text);
  }

  /** 更新敏感词 */
  @Put(':id')
  @Perm('sensitive:manage')
  @Log('sensitive.update', 'sensitive-word')
  @ApiOperation({ summary: '更新敏感词' })
  update(@Param('id') id: string, @Body() dto: UpdateSensitiveWordDto) {
    return this.sensitiveWordService.update(id, dto);
  }

  /** 删除敏感词 */
  @Delete(':id')
  @Perm('sensitive:manage')
  @Log('sensitive.delete', 'sensitive-word')
  @ApiOperation({ summary: '删除敏感词' })
  remove(@Param('id') id: string) {
    return this.sensitiveWordService.remove(id);
  }
}
