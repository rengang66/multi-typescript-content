import { Injectable } from '@nestjs/common';
import { BusinessException } from '../../common/src';
import { CONTENT_ERRORS, FIELD_TYPES } from './content.constants';

/** 模型字段定义 */
export interface ModelFieldInput {
  id?: string;
  fieldKey: string;
  name: string;
  fieldType: (typeof FIELD_TYPES)[number];
  required?: boolean;
  defaultValue?: string | null;
  validationRule?: string | null;
  sort?: number;
}

/**
 * 动态字段校验：按模型定义校验 extFields，返回字段级错误。
 */
@Injectable()
export class ContentModelValidator {
  /**
   * 校验 extFields，失败抛 400 并带字段级 details。
   * @param fields 模型字段
   * @param extFields 待校验数据
   */
  validate(fields: ModelFieldInput[], extFields: Record<string, unknown> | null | undefined): void {
    const data = extFields ?? {};
    const issues: Array<{ field: string; message: string }> = [];
    for (const field of fields) {
      const value = data[field.fieldKey];
      if (value === undefined || value === null || value === '') {
        if (field.required) issues.push({ field: field.fieldKey, message: 'required' });
        continue;
      }
      if (!this.typeMatched(field, value)) {
        issues.push({ field: field.fieldKey, message: `type:${field.fieldType}` });
        continue;
      }
      if (field.fieldType === 'SELECT' && field.validationRule) {
        const options = field.validationRule.split(',').map((item) => item.trim()).filter(Boolean);
        if (options.length > 0) {
          const values = Array.isArray(value) ? value : [value];
          if (values.some((item) => !options.includes(String(item)))) {
            issues.push({ field: field.fieldKey, message: 'select:option' });
          }
        }
      }
      if (field.fieldType === 'DATE' && Number.isNaN(Date.parse(String(value)))) {
        issues.push({ field: field.fieldKey, message: 'date:invalid' });
      }
    }
    if (issues.length > 0) {
      throw new BusinessException(CONTENT_ERRORS.MODEL_FIELD_INVALID, 'error.content.modelFieldInvalid', 400, {
        issues,
      });
    }
  }

  /**
   * 单字段类型匹配。
   * @param field 字段定义
   * @param value 字段值
   */
  private typeMatched(field: ModelFieldInput, value: unknown): boolean {
    switch (field.fieldType) {
      case 'TEXT':
      case 'RICH_TEXT':
      case 'DATE':
      case 'RELATION':
        return typeof value === 'string';
      case 'SELECT':
        return typeof value === 'string' || (Array.isArray(value) && value.every((item) => typeof item === 'string'));
      case 'IMAGE':
      case 'VIDEO':
      case 'ATTACHMENT':
        return (
          typeof value === 'string' ||
          (Array.isArray(value) && value.every((item) => typeof item === 'string'))
        );
      default:
        return true;
    }
  }
}
