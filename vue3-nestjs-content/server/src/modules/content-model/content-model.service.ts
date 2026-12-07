import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { stringifyJson } from '../../common/utils/json-field';
import { CreateFieldDto, CreateModelDto, UpdateFieldDto, UpdateModelDto } from './dto/content-model.dto';
import { buildExtFieldsSchema, validateExtFields, ValidatorField } from './validator';

/**
 * 内容模型与动态字段服务。
 */
@Injectable()
export class ContentModelService {
  constructor(private readonly prisma: PrismaService) {}

  /** 模型列表（含字段） */
  async list() {
    const models = await this.prisma.contentModel.findMany({
      include: { fields: { orderBy: { sort: 'asc' } } },
      orderBy: { createdAt: 'asc' },
    });
    return models;
  }

  /**
   * 模型详情。
   * @param id 模型 id
   */
  async detail(id: string) {
    const model = await this.prisma.contentModel.findUnique({
      where: { id },
      include: { fields: { orderBy: { sort: 'asc' } } },
    });
    if (!model) throw new NotFoundException('内容模型不存在');
    return model;
  }

  /**
   * 新建模型。
   * @param dto 模型信息
   */
  async create(dto: CreateModelDto) {
    const exists = await this.prisma.contentModel.findUnique({ where: { code: dto.code } });
    if (exists) throw new BadRequestException('模型编码已存在');
    return this.prisma.contentModel.create({ data: dto });
  }

  /**
   * 更新模型。
   * @param id 模型 id
   * @param dto 更新内容
   */
  async update(id: string, dto: UpdateModelDto) {
    await this.detail(id);
    return this.prisma.contentModel.update({ where: { id }, data: dto });
  }

  /**
   * 删除模型（被栏目或内容引用时拒绝）。
   * @param id 模型 id
   */
  async remove(id: string) {
    await this.detail(id);
    const [contentCount, categoryCount] = await this.prisma.$transaction([
      this.prisma.content.count({ where: { modelId: id, deletedAt: null } }),
      this.prisma.category.count({ where: { modelId: id } }),
    ]);
    if (contentCount > 0) throw new BadRequestException('模型下存在内容，无法删除');
    if (categoryCount > 0) throw new BadRequestException('模型被栏目引用，无法删除');
    await this.prisma.contentModel.delete({ where: { id } });
    return { success: true };
  }

  /**
   * 新增字段。
   * @param modelId 模型 id
   * @param dto 字段定义
   */
  async addField(modelId: string, dto: CreateFieldDto) {
    await this.detail(modelId);
    return this.prisma.contentModelField.create({
      data: {
        modelId,
        fieldKey: dto.fieldKey,
        label: dto.label,
        type: dto.type,
        required: dto.required ?? false,
        defaultValue: dto.defaultValue,
        rules: dto.rules ? stringifyJson(dto.rules) : null,
        options: dto.options ? stringifyJson(dto.options) : null,
        sort: dto.sort ?? 0,
      },
    });
  }

  /**
   * 更新字段；修改类型前检查已有内容是否使用该字段。
   * @param modelId 模型 id
   * @param fieldId 字段 id
   * @param dto 更新内容
   */
  async updateField(modelId: string, fieldId: string, dto: UpdateFieldDto) {
    const field = await this.prisma.contentModelField.findFirst({ where: { id: fieldId, modelId } });
    if (!field) throw new NotFoundException('字段不存在');
    if (dto.type && dto.type !== field.type) {
      await this.assertFieldUnused(modelId, field.fieldKey, '字段已被内容使用，不能修改类型');
    }
    return this.prisma.contentModelField.update({
      where: { id: fieldId },
      data: {
        label: dto.label,
        type: dto.type,
        required: dto.required,
        defaultValue: dto.defaultValue,
        rules: dto.rules ? stringifyJson(dto.rules) : undefined,
        options: dto.options ? stringifyJson(dto.options) : undefined,
        sort: dto.sort,
      },
    });
  }

  /**
   * 删除字段；已被内容使用时拒绝。
   * @param modelId 模型 id
   * @param fieldId 字段 id
   */
  async removeField(modelId: string, fieldId: string) {
    const field = await this.prisma.contentModelField.findFirst({ where: { id: fieldId, modelId } });
    if (!field) throw new NotFoundException('字段不存在');
    await this.assertFieldUnused(modelId, field.fieldKey, '字段已被内容使用，不能删除');
    await this.prisma.contentModelField.delete({ where: { id: fieldId } });
    return { success: true };
  }

  /**
   * 获取模型的动态校验器。
   * @param modelId 模型 id
   */
  async getValidator(modelId: string) {
    const fields = await this.prisma.contentModelField.findMany({ where: { modelId }, orderBy: { sort: 'asc' } });
    const validatorFields: ValidatorField[] = fields.map((field) => ({
      fieldKey: field.fieldKey,
      label: field.label,
      type: field.type,
      required: field.required,
      rules: field.rules,
      options: field.options,
    }));
    return { fields: validatorFields, schema: buildExtFieldsSchema(validatorFields) };
  }

  /**
   * 校验并返回规范化后的动态字段。
   * @param modelId 模型 id
   * @param extFields 动态字段数据
   */
  async validateExtFields(modelId: string, extFields: Record<string, unknown>): Promise<Record<string, unknown>> {
    const fields = await this.prisma.contentModelField.findMany({ where: { modelId } });
    const validatorFields: ValidatorField[] = fields.map((field) => ({
      fieldKey: field.fieldKey,
      label: field.label,
      type: field.type,
      required: field.required,
      rules: field.rules,
      options: field.options,
    }));
    const result = validateExtFields(validatorFields, extFields ?? {});
    if (!result.success) {
      const message = result.errors.map((item) => item.message).join('；');
      throw new BadRequestException(message || '动态字段校验失败');
    }
    return result.value;
  }

  /**
   * 检查字段是否已被内容使用。
   * @param modelId 模型 id
   * @param fieldKey 字段 key
   * @param message 拒绝提示
   */
  private async assertFieldUnused(modelId: string, fieldKey: string, message: string): Promise<void> {
    const used = await this.prisma.content.count({
      where: { modelId, deletedAt: null, extFields: { contains: `"${fieldKey}"` } },
    });
    if (used > 0) throw new BadRequestException(`${message}（涉及 ${used} 条内容）`);
  }
}
