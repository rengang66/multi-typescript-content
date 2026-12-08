import { z } from 'zod';
import { pageQuerySchema } from '../../common/src';
import { BODY_FORMATS, CONTENT_TYPES } from './content.constants';

/** 内容创建入参 */
export const contentCreateSchema = z.object({
  siteId: z.string().min(1),
  categoryId: z.string().min(1),
  modelId: z.string().min(1),
  type: z.enum(CONTENT_TYPES),
  title: z.string().min(1).max(300),
  subtitle: z.string().max(300).nullish(),
  summary: z.string().max(2000).nullish(),
  coverUrl: z.string().nullish(),
  author: z.string().max(100).nullish(),
  source: z.string().max(200).nullish(),
  body: z.string().nullish(),
  bodyFormat: z.enum(BODY_FORMATS).default('HTML'),
  seoTitle: z.string().max(300).nullish(),
  seoKeywords: z.string().max(500).nullish(),
  seoDescription: z.string().max(500).nullish(),
  urlAlias: z.string().max(200).nullish(),
  isOriginal: z.boolean().optional(),
  weight: z.coerce.number().int().optional(),
  isTop: z.boolean().optional(),
  isRecommend: z.boolean().optional(),
  extFields: z.record(z.unknown()).nullish(),
  publishAt: z.string().datetime().nullish(),
  tagIds: z.array(z.string()).optional(),
});

/** 内容更新入参（部分字段） */
export const contentUpdateSchema = contentCreateSchema.partial();

/** 草稿保存入参 */
export const contentDraftSchema = contentCreateSchema
  .pick({ title: true, subtitle: true, summary: true, body: true, bodyFormat: true, coverUrl: true, extFields: true })
  .partial();

/** 列表查询 */
export const contentListQuerySchema = pageQuerySchema.extend({
  siteId: z.string().optional(),
  categoryId: z.string().optional(),
  status: z.string().optional(),
  keyword: z.string().optional(),
});

/** 全文检索查询 */
export const contentSearchQuerySchema = pageQuerySchema.extend({
  q: z.string().min(1),
});

/** 敏感词检测入参 */
export const sensitiveCheckSchema = z.object({ text: z.string().min(1).max(200000) });

/** 模型创建 */
export const modelCreateSchema = z.object({
  name: z.string().min(1),
  code: z.string().min(2).max(60),
  fields: z
    .array(
      z.object({
        fieldKey: z.string().min(1),
        name: z.string().min(1),
        fieldType: z.string(),
        required: z.boolean().optional(),
        defaultValue: z.string().nullish(),
        validationRule: z.string().nullish(),
        sort: z.number().int().optional(),
      }),
    )
    .optional(),
});

/** 模型更新 */
export const modelUpdateSchema = z.object({
  name: z.string().optional(),
  fields: z
    .array(
      z.object({
        id: z.string().optional(),
        fieldKey: z.string().min(1),
        name: z.string().min(1),
        fieldType: z.string(),
        required: z.boolean().optional(),
        defaultValue: z.string().nullish(),
        validationRule: z.string().nullish(),
        sort: z.number().int().optional(),
      }),
    )
    .optional(),
  force: z.coerce.boolean().optional(),
});

/** 分类创建 */
export const classificationCreateSchema = z.object({
  name: z.string().min(1),
  parentId: z.string().optional(),
  sort: z.coerce.number().int().optional(),
});

/** 标签创建 */
export const tagCreateSchema = z.object({ name: z.string().min(1).max(50) });

/** 审核流程创建 */
export const auditFlowCreateSchema = z.object({
  name: z.string().min(1),
  scope: z.string().min(1),
  nodes: z
    .array(
      z.object({
        mode: z.enum(['COUNTERSIGN', 'OR_SIGN']),
        auditorType: z.enum(['USER', 'ROLE']),
        auditorIds: z.array(z.string()).min(1),
        timeoutHours: z.coerce.number().int().optional(),
      }),
    )
    .min(1),
});

/** 审核意见 */
export const auditApproveSchema = z.object({ comment: z.string().optional() });
export const auditRejectSchema = z.object({ comment: z.string().min(1) });

/** 敏感词创建 */
export const sensitiveWordCreateSchema = z.object({
  word: z.string().min(1).max(100),
  category: z.string().optional(),
  level: z.coerce.number().int().min(1).max(5).optional(),
  block: z.boolean().optional(),
});

/** 版本差异查询 */
export const versionDiffQuerySchema = z.object({
  from: z.coerce.number().int().min(1),
  to: z.coerce.number().int().min(1),
});
