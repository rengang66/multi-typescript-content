import { z } from 'zod';
import { pageQuerySchema } from '../../common/src';
import { PUBLISH_CHANNELS } from './publish.constants';

/** 站点创建 */
export const siteCreateSchema = z.object({
  name: z.string().min(1),
  code: z.string().min(2).max(40),
  status: z.coerce.number().int().optional(),
});

/** 站点更新 */
export const siteUpdateSchema = z.object({
  name: z.string().optional(),
  status: z.coerce.number().int().optional(),
  config: z.string().nullish(),
});

/** 栏目创建 */
export const categoryCreateSchema = z.object({
  siteId: z.string().min(1),
  parentId: z.string().optional(),
  name: z.string().min(1),
  url: z.string().optional(),
  template: z.string().optional(),
  modelId: z.string().optional(),
  sort: z.coerce.number().int().optional(),
  sortRule: z.enum(['WEIGHT', 'createdAt', 'sort']).optional(),
});

/** 栏目更新 */
export const categoryUpdateSchema = z.object({
  name: z.string().optional(),
  url: z.string().nullish(),
  template: z.string().nullish(),
  modelId: z.string().nullish(),
  sort: z.coerce.number().int().optional(),
  sortRule: z.string().optional(),
  seoConfig: z.string().nullish(),
});

/** 栏目移动 */
export const categoryMoveSchema = z.object({
  parentId: z.string().nullish(),
  sort: z.coerce.number().int().optional(),
});

/** 栏目列表查询 */
export const categoryListQuerySchema = z.object({
  siteId: z.string().optional(),
  tree: z.coerce.boolean().optional(),
});

/** 发布请求 */
export const publishRequestSchema = z.object({
  contentId: z.string().min(1),
  channels: z.array(z.enum(PUBLISH_CHANNELS)).optional(),
  publishAt: z.string().datetime().nullish(),
});

/** 下线请求 */
export const offlineSchema = z.object({ offlineAt: z.string().datetime().nullish() });

/** 发布记录查询 */
export const publishRecordQuerySchema = pageQuerySchema.extend({
  contentId: z.string().optional(),
  status: z.string().optional(),
});

/** 推荐位创建 */
export const recommendSlotCreateSchema = z.object({
  siteId: z.string().min(1),
  name: z.string().min(1),
  position: z.string().min(1),
  size: z.string().optional(),
  startAt: z.string().datetime().optional(),
  endAt: z.string().datetime().optional(),
});

/** 推荐位条目替换 */
export const recommendItemsSchema = z.object({
  items: z.array(z.object({ contentId: z.string().min(1), sort: z.coerce.number().int().optional() })),
});
