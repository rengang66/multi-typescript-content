import { Body, Controller, Get, Param, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { PERMISSIONS, RequirePermissions, zodPipe } from '../../common/src';
import { SystemConfigService } from './system-config.service';

const upsertSchema = z.object({
  items: z
    .array(
      z.object({
        key: z.string().min(1),
        value: z.string(),
        group: z.string().min(1),
        encrypted: z.boolean().optional(),
      }),
    )
    .min(1),
});

const listQuerySchema = z.object({ group: z.string().optional() });

/**
 * 系统配置接口（加密项默认脱敏）。
 */
@Controller('configs')
export class ConfigController {
  constructor(private readonly config: SystemConfigService) {}

  /**
   * 列出配置。
   * @param query 分组过滤
   */
  @Get()
  @RequirePermissions(PERMISSIONS.configView)
  async list(@Query(zodPipe(listQuerySchema)) query: z.infer<typeof listQuerySchema>) {
    return this.config.list(query.group);
  }

  /**
   * 读取某一分组配置。
   * @param group 分组名
   */
  @Get(':group')
  @RequirePermissions(PERMISSIONS.configView)
  async group(@Param('group') group: string) {
    return this.config.list(group);
  }

  /**
   * 批量保存配置（写库后触发热更新）。
   * @param body 配置项
   */
  @Put()
  @RequirePermissions(PERMISSIONS.configManage)
  async upsert(@Body(zodPipe(upsertSchema)) body: z.infer<typeof upsertSchema>) {
    await this.config.upsert(body.items);
    return { success: true };
  }
}
