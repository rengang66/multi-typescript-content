import { Injectable } from '@nestjs/common';
import { BusinessException, bizError } from '../../common/src';
import { CONTENT_ERRORS } from './content.constants';
import { ContentPrismaService } from './prisma/content.prisma.service';
import type { ModelFieldInput } from './content-model.validator';

/** 动态字段值 */
type ExtFields = Record<string, unknown>;

/**
 * 内容模型服务：模型与字段 CRUD，字段变更前做兼容性检查。
 */
@Injectable()
export class ContentModelService {
  constructor(private readonly prisma: ContentPrismaService) {}

  /** 模型列表（含字段） */
  async list() {
    return this.prisma.contentModel.findMany({
      include: { fields: { orderBy: { sort: 'asc' } } },
      orderBy: { code: 'asc' },
    });
  }

  /**
   * 创建模型与字段。
   * @param input 模型定义
   */
  async create(input: {
    name: string;
    code: string;
    fields?: Array<{
      fieldKey: string;
      name: string;
      fieldType: string;
      required?: boolean;
      defaultValue?: string | null;
      validationRule?: string | null;
      sort?: number;
    }>;
  }) {
    const exists = await this.prisma.contentModel.findUnique({ where: { code: input.code } });
    if (exists) throw bizError.conflict('error.content.modelCodeExists');
    const keys = new Set<string>();
    for (const field of input.fields ?? []) {
      if (keys.has(field.fieldKey)) throw bizError.badRequest('error.content.modelFieldDuplicated');
      keys.add(field.fieldKey);
    }
    const model = await this.prisma.write(() =>
      this.prisma.contentModel.create({
        data: {
          name: input.name,
          code: input.code,
          fields: {
            create: (input.fields ?? []).map((field, index) => ({
              fieldKey: field.fieldKey,
              name: field.name,
              fieldType: field.fieldType,
              required: field.required ?? false,
              defaultValue: field.defaultValue ?? null,
              validationRule: field.validationRule ?? null,
              sort: field.sort ?? index,
            })),
          },
        },
      }),
    );
    return { id: model.id };
  }

  /**
   * 更新模型：字段删除或类型变更时统计受影响内容，未 force 时阻断。
   * @param id 模型 id
   * @param input 更新内容
   * @param force 是否强制生效
   */
  async update(
    id: string,
    input: {
      name?: string;
      fields?: Array<{
        id?: string;
        fieldKey: string;
        name: string;
        fieldType: string;
        required?: boolean;
        defaultValue?: string | null;
        validationRule?: string | null;
        sort?: number;
      }>;
    },
    force: boolean,
  ) {
    const model = await this.prisma.contentModel.findUnique({ where: { id }, include: { fields: true } });
    if (!model) throw bizError.notFound('error.content.modelNotFound');

    const nextFields = input.fields ?? model.fields;
    const affected = await this.detectAffected(model.id, model.fields, nextFields);
    if (affected.total > 0 && !force) {
      throw new BusinessException(CONTENT_ERRORS.MODEL_FIELD_INVALID, 'error.content.modelFieldAffected', 409, {
        affected,
      });
    }

    await this.prisma.write(async () => {
      if (input.name) await this.prisma.contentModel.update({ where: { id }, data: { name: input.name } });
      if (input.fields) {
        const keepIds = input.fields.map((field) => field.id).filter((fieldId): fieldId is string => Boolean(fieldId));
        await this.prisma.contentModelField.deleteMany({
          where: { modelId: id, ...(keepIds.length ? { id: { notIn: keepIds } } : {}) },
        });
        for (const [index, field] of input.fields.entries()) {
          if (field.id) {
            await this.prisma.contentModelField.update({
              where: { id: field.id },
              data: {
                fieldKey: field.fieldKey,
                name: field.name,
                fieldType: field.fieldType,
                required: field.required ?? false,
                defaultValue: field.defaultValue ?? null,
                validationRule: field.validationRule ?? null,
                sort: field.sort ?? index,
              },
            });
          } else {
            await this.prisma.contentModelField.create({
              data: {
                modelId: id,
                fieldKey: field.fieldKey,
                name: field.name,
                fieldType: field.fieldType,
                required: field.required ?? false,
                defaultValue: field.defaultValue ?? null,
                validationRule: field.validationRule ?? null,
                sort: field.sort ?? index,
              },
            });
          }
        }
      }
    });
    return { success: true };
  }

  /**
   * 删除模型（存在内容引用时拒绝）。
   * @param id 模型 id
   */
  async remove(id: string) {
    const used = await this.prisma.content.count({ where: { modelId: id, deletedAt: null } });
    if (used > 0) {
      throw new BusinessException(CONTENT_ERRORS.MODEL_FIELD_INVALID, 'error.content.modelInUse', 409, { used });
    }
    await this.prisma.write(async () => {
      await this.prisma.contentModelField.deleteMany({ where: { modelId: id } });
      await this.prisma.contentModel.delete({ where: { id } });
    });
    return { success: true };
  }

  /**
   * 统计字段删除/改类型会影响的内容数量。
   * @param modelId 模型 id
   * @param before 原字段
   * @param after 新字段
   */
  private async detectAffected(
    modelId: string,
    before: Array<{ id: string; fieldKey: string; fieldType: string }>,
    after: Array<{ id?: string; fieldKey: string; fieldType: string }>,
  ): Promise<{ total: number; fields: Array<{ fieldKey: string; count: number; reason: string }> }> {
    const changed = before.filter((oldField) => {
      const next = after.find((field) => field.id === oldField.id || field.fieldKey === oldField.fieldKey);
      return !next || next.fieldType !== oldField.fieldType;
    });
    const fields: Array<{ fieldKey: string; count: number; reason: string }> = [];
    for (const field of changed) {
      const count = await this.prisma.content.count({
        where: { modelId, deletedAt: null, extFields: { contains: `"${field.fieldKey}"` } },
      });
      if (count > 0) {
        const next = after.find((item) => item.id === field.id || item.fieldKey === field.fieldKey);
        fields.push({ fieldKey: field.fieldKey, count, reason: next ? 'TYPE_CHANGED' : 'REMOVED' });
      }
    }
    return { total: fields.reduce((sum, item) => sum + item.count, 0), fields };
  }

  /**
   * 读取模型字段（供校验使用）。
   * @param modelId 模型 id
   */
  async fieldsOf(modelId: string): Promise<ModelFieldInput[]> {
    const model = await this.prisma.contentModel.findUnique({ where: { id: modelId }, include: { fields: true } });
    if (!model) throw bizError.notFound('error.content.modelNotFound');
    return model.fields as unknown as ModelFieldInput[];
  }

  /**
   * 解析 extFields JSON 文本。
   * @param raw 原始文本
   */
  parseExtFields(raw: string | null | undefined): ExtFields | null {
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as unknown;
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as ExtFields) : null;
    } catch {
      throw new BusinessException(CONTENT_ERRORS.MODEL_FIELD_INVALID, 'error.content.extFieldsInvalid', 400);
    }
  }
}
