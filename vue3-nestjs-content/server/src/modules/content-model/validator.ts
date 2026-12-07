import { z } from 'zod';
import { parseJson } from '../../common/utils/json-field';

/** 动态字段规则结构 */
export interface FieldRules {
  min?: number;
  max?: number;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
}

/** 参与校验的字段信息 */
export interface ValidatorField {
  fieldKey: string;
  label: string;
  type: string;
  required: boolean;
  rules: string | null;
  options: string | null;
}

/** 校验结果 */
export interface ExtFieldsValidationResult {
  success: boolean;
  errors: Array<{ field: string; message: string }>;
  value: Record<string, unknown>;
}

/**
 * 依据单个字段定义构建 zod schema。
 * @param field 字段定义
 */
function buildFieldSchema(field: ValidatorField): z.ZodTypeAny {
  const rules = parseJson<FieldRules>(field.rules, {});
  const options = parseJson<string[]>(field.options, []);
  let schema: z.ZodTypeAny;

  switch (field.type) {
    case 'number': {
      let numberSchema = z.number({ invalid_type_error: `${field.label}必须为数字` });
      if (typeof rules.min === 'number') numberSchema = numberSchema.min(rules.min, `${field.label}不能小于 ${rules.min}`);
      if (typeof rules.max === 'number') numberSchema = numberSchema.max(rules.max, `${field.label}不能大于 ${rules.max}`);
      schema = numberSchema;
      break;
    }
    case 'date': {
      schema = z.string().refine((value) => !Number.isNaN(Date.parse(value)), `${field.label}日期格式不正确`);
      break;
    }
    case 'select': {
      schema = options.length ? z.enum(options as [string, ...string[]]) : z.string();
      break;
    }
    case 'image':
    case 'video':
    case 'file':
    case 'relation': {
      schema = z.union([z.string(), z.array(z.string())]);
      break;
    }
    default: {
      let stringSchema = z.string({ invalid_type_error: `${field.label}必须为字符串` });
      if (rules.minLength) stringSchema = stringSchema.min(rules.minLength, `${field.label}至少 ${rules.minLength} 个字符`);
      if (rules.maxLength) stringSchema = stringSchema.max(rules.maxLength, `${field.label}最多 ${rules.maxLength} 个字符`);
      if (rules.pattern) {
        try {
          stringSchema = stringSchema.regex(new RegExp(rules.pattern), `${field.label}格式不正确`);
        } catch {
          // 非法正则忽略，避免字段配置错误导致保存全部失败
        }
      }
      schema = stringSchema;
      break;
    }
  }

  if (field.required) {
    return schema.refine((value) => {
      if (value === null || value === undefined) return false;
      if (typeof value === 'string') return value.trim().length > 0;
      if (Array.isArray(value)) return value.length > 0;
      return true;
    }, `${field.label}为必填项`);
  }
  return schema.optional().nullable();
}

/**
 * 依据模型字段动态构建 extFields zod schema。
 * @param fields 字段定义列表
 */
export function buildExtFieldsSchema(fields: ValidatorField[]): z.ZodObject<Record<string, z.ZodTypeAny>> {
  const shape: Record<string, z.ZodTypeAny> = {};
  fields.forEach((field) => {
    shape[field.fieldKey] = buildFieldSchema(field);
  });
  return z.object(shape).passthrough();
}

/**
 * 校验动态字段数据并返回字段级错误。
 * @param fields 字段定义
 * @param data 待校验数据
 */
export function validateExtFields(fields: ValidatorField[], data: Record<string, unknown>): ExtFieldsValidationResult {
  if (!fields.length) return { success: true, errors: [], value: data ?? {} };
  const schema = buildExtFieldsSchema(fields);
  const result = schema.safeParse(data ?? {});
  if (result.success) {
    return { success: true, errors: [], value: result.data as Record<string, unknown> };
  }
  return {
    success: false,
    errors: result.error.issues.map((issue) => ({
      field: String(issue.path[0] ?? ''),
      message: issue.message,
    })),
    value: {},
  };
}
