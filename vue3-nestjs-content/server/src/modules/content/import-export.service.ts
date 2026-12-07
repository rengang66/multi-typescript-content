import { Injectable } from '@nestjs/common';
import * as ExcelJS from 'exceljs';
import * as mammoth from 'mammoth';
import { PrismaService } from '../../prisma/prisma.service';
import { CONTENT_STATUS_LABELS } from '../../common/constants/status';
import { parseJson } from '../../common/utils/json-field';
import { CreateContentDto } from './dto/content.dto';

/** 导入模板列定义 */
const BASE_COLUMNS = [
  { header: '标题', key: 'title', width: 32 },
  { header: '摘要', key: 'summary', width: 40 },
  { header: '作者', key: 'author', width: 16 },
  { header: '来源', key: 'source', width: 20 },
  { header: '封面URL', key: 'coverUrl', width: 32 },
  { header: '正文', key: 'body', width: 60 },
];

/**
 * 导入导出服务：Excel/Word 解析与模板生成。
 */
@Injectable()
export class ImportExportService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 依据模型字段生成导入模板（含字段说明页）。
   * @param modelId 模型 id
   */
  async buildTemplate(modelId: string): Promise<Buffer> {
    const model = await this.prisma.contentModel.findUnique({
      where: { id: modelId },
      include: { fields: { orderBy: { sort: 'asc' } } },
    });
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('内容导入');
    sheet.columns = [
      ...BASE_COLUMNS,
      ...(model?.fields ?? []).map((field) => ({ header: field.label, key: field.fieldKey, width: 24 })),
    ];
    sheet.getRow(1).font = { bold: true };
    sheet.addRow({
      title: '示例：内容标题',
      summary: '示例摘要（导入前请删除示例行）',
      author: '内容团队',
      source: '本站',
      coverUrl: '',
      body: '<p>示例正文</p>',
    });
    const intro = workbook.addWorksheet('字段说明');
    intro.columns = [
      { header: '字段键', key: 'fieldKey', width: 20 },
      { header: '字段名称', key: 'label', width: 20 },
      { header: '类型', key: 'type', width: 14 },
      { header: '必填', key: 'required', width: 10 },
    ];
    (model?.fields ?? []).forEach((field) => {
      intro.addRow({ fieldKey: field.fieldKey, label: field.label, type: field.type, required: field.required ? '是' : '否' });
    });
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  /**
   * 解析 Excel 为待创建内容与错误行汇总。
   * @param buffer 文件内容
   * @param modelId 模型 id
   * @param categoryId 默认栏目
   * @param userId 创作人
   */
  async parseImportFile(
    buffer: Buffer,
    modelId: string,
    categoryId: string,
  ): Promise<{ items: CreateContentDto[]; errors: Array<{ row: number; message: string }> }> {
    const model = await this.prisma.contentModel.findUnique({
      where: { id: modelId },
      include: { fields: { orderBy: { sort: 'asc' } } },
    });
    const fieldKeyByLabel = new Map<string, string>();
    (model?.fields ?? []).forEach((field) => fieldKeyByLabel.set(field.label.trim(), field.fieldKey));

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    const sheet = workbook.worksheets[0];
    if (!sheet) return { items: [], errors: [{ row: 0, message: '文件中没有工作表' }] };

    const headerMap = new Map<number, string>();
    sheet.getRow(1).eachCell((cell, col) => {
      const label = String(cell.value ?? '').trim();
      headerMap.set(col, label);
    });

    const items: CreateContentDto[] = [];
    const errors: Array<{ row: number; message: string }> = [];
    for (let rowIndex = 2; rowIndex <= sheet.rowCount; rowIndex += 1) {
      const row = sheet.getRow(rowIndex);
      const record: Record<string, unknown> = {};
      const extFields: Record<string, unknown> = {};
      headerMap.forEach((label, col) => {
        const raw = row.getCell(col).value;
        const value = raw === null || raw === undefined ? '' : String((raw as { text?: string }).text ?? raw).trim();
        if (!value) return;
        const extKey = fieldKeyByLabel.get(label);
        if (extKey) {
          extFields[extKey] = value;
        } else {
          const baseKey = BASE_COLUMNS.find((item) => item.header === label)?.key;
          if (baseKey) record[baseKey] = value;
        }
      });
      if (!record.title) {
        // 跳过空行，但记录缺标题的非空行
        if (Object.keys(record).length || Object.keys(extFields).length) {
          errors.push({ row: rowIndex, message: '标题不能为空' });
        }
        continue;
      }
      items.push({
        ...(record as unknown as CreateContentDto),
        categoryId,
        modelId,
        extFields,
      });
    }
    return { items, errors };
  }

  /**
   * 解析 Word 为 HTML 正文。
   * @param buffer 文件内容
   * @param fallbackTitle 兜底标题（文件名）
   */
  async parseWord(buffer: Buffer, fallbackTitle: string): Promise<{ title: string; body: string }> {
    const result = await mammoth.convertToHtml({ buffer });
    const html = result.value ?? '';
    const heading = /<h[1-3][^>]*>(.*?)<\/h[1-3]>/i.exec(html);
    const title = heading ? heading[1].replace(/<[^>]+>/g, '').trim() : fallbackTitle.replace(/\.docx?$/i, '');
    return { title: title || '未命名文档', body: html };
  }

  /**
   * 生成内容导出 Excel。
   * @param rows 内容列表
   */
  async buildExport(rows: Array<Record<string, any>>): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('内容列表');
    sheet.columns = [
      { header: 'ID', key: 'id', width: 26 },
      { header: '标题', key: 'title', width: 40 },
      { header: '栏目', key: 'categoryName', width: 18 },
      { header: '模型', key: 'modelName', width: 14 },
      { header: '状态', key: 'statusLabel', width: 12 },
      { header: '作者', key: 'author', width: 16 },
      { header: '排序权重', key: 'weight', width: 10 },
      { header: '发布时间', key: 'publishedAt', width: 22 },
      { header: '创建时间', key: 'createdAt', width: 22 },
      { header: '扩展字段', key: 'extFields', width: 50 },
    ];
    rows.forEach((row) => {
      sheet.addRow({
        id: row.id,
        title: row.title,
        categoryName: row.category?.name ?? '',
        modelName: row.model?.name ?? '',
        statusLabel: CONTENT_STATUS_LABELS[row.status] ?? row.status,
        author: row.author ?? '',
        weight: row.weight,
        publishedAt: row.publishedAt ? new Date(row.publishedAt).toISOString() : '',
        createdAt: new Date(row.createdAt).toISOString(),
        extFields: row.extFields ?? '',
      });
    });
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  /**
   * 读取内容扩展字段 JSON（供导出使用）。
   * @param value 原始字符串
   */
  parseExt(value: string | null): Record<string, unknown> {
    return parseJson<Record<string, unknown>>(value, {});
  }
}
