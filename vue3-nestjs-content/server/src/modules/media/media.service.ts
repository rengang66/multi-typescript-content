import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { promises as fs } from 'fs';
import * as path from 'path';
import sharp from 'sharp';
import { PrismaService } from '../../prisma/prisma.service';
import { MEDIA_TYPE } from '../../common/constants/status';
import { AuthUser } from '../../common/types';
import { parseJson, stringifyJson } from '../../common/utils/json-field';
import { guessMediaType } from '../../common/utils/media-type';
import { buildPageResult, parsePagination } from '../../common/utils/pagination';
import { STORAGE_ADAPTER, StorageAdapter } from '../../infra/storage/storage.adapter';
import { QueryMediaDto, UpdateMediaDto } from './dto/media.dto';

/** 上传文件输入（multer memoryStorage 产出的最小字段集） */
export interface UploadFileInput {
  buffer: Buffer;
  originalname: string;
  mimetype?: string;
  size?: number;
}

/** 媒体引用类型：内容正文 */
const REF_TYPE_CONTENT = 'CONTENT';
/** 图片压缩后的最大宽高 */
const MAX_IMAGE_EDGE = 2560;
/** 分片临时目录名 */
const CHUNK_DIR_NAME = '.chunks';
/** 扩展名到 MIME 的兜底映射（分片合并时没有 mimetype） */
const EXT_MIME_MAP: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain',
  zip: 'application/zip',
};

/**
 * 媒体服务：上传校验与压缩、分片合并、引用登记、列表与统计。
 * 文件 IO 与 sharp 处理全部在事务外完成，事务仅用于数据库写入。
 */
@Injectable()
export class MediaService {
  private readonly logger = new Logger(MediaService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    @Inject(STORAGE_ADAPTER) private readonly storage: StorageAdapter,
  ) {}

  /**
   * 上传单个文件：大小/MIME/图片魔数校验 → 图片压缩与水印 → 落盘 → 写媒体记录。
   * @param file 上传文件
   * @param user 当前登录用户
   */
  async upload(file: UploadFileInput, user?: AuthUser) {
    if (!file || !file.buffer?.length) throw new BadRequestException('未接收到上传文件');
    const filename = file.originalname?.trim() || `upload-${Date.now()}`;
    const mime = (file.mimetype || this.resolveMimeByFilename(filename)).toLowerCase();
    const size = file.size ?? file.buffer.length;
    this.assertSize(size);
    await this.assertMimeAllowed(mime);

    const type = guessMediaType(mime, filename);
    let buffer = file.buffer;
    let meta: Record<string, number> | null = null;

    if (type === MEDIA_TYPE.IMAGE) {
      this.assertImageMagic(buffer, mime);
      const compressed = await this.compressImage(buffer, filename);
      buffer = compressed.buffer;
      meta = { width: compressed.width, height: compressed.height };
      const watermarkText = await this.getWatermarkText();
      if (watermarkText) {
        buffer = await this.applyWatermark(buffer, watermarkText);
      }
    }

    const saved = await this.storage.save({ buffer, originalname: filename, mimeType: mime });
    const record = await this.prisma.media.create({
      data: {
        name: filename,
        type,
        url: saved.url,
        size: saved.size,
        mimeType: mime || null,
        tags: stringifyJson([]),
        meta: meta ? stringifyJson(meta) : null,
        createdBy: user?.id ?? 'system',
      },
    });
    return this.toView(record);
  }

  /**
   * 保存单个分片到 uploads/.chunks/<uploadId>/<index>。
   * @param file 分片文件
   * @param uploadId 上传会话标识
   * @param index 分片序号（从 0 开始）
   */
  async uploadChunk(file: UploadFileInput, uploadId: string, index: number) {
    if (!file || !file.buffer?.length) throw new BadRequestException('未接收到分片文件');
    this.assertUploadId(uploadId);
    if (!Number.isInteger(index) || index < 0) throw new BadRequestException('分片序号不合法');
    const dir = this.chunkDir(uploadId);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, String(index)), file.buffer);
    return { uploadId, index, size: file.buffer.length };
  }

  /**
   * 按序号合并分片并复用上传逻辑，成功后清理临时目录。
   * @param uploadId 上传会话标识
   * @param filename 合并后的文件名
   * @param user 当前登录用户
   */
  async mergeChunks(uploadId: string, filename: string, user?: AuthUser) {
    this.assertUploadId(uploadId);
    const dir = this.chunkDir(uploadId);
    let entries: string[];
    try {
      entries = await fs.readdir(dir);
    } catch {
      throw new BadRequestException('分片不存在或已过期');
    }
    const indexes = entries
      .filter((name) => /^\d+$/.test(name))
      .map((name) => Number.parseInt(name, 10))
      .sort((a, b) => a - b);
    if (!indexes.length) throw new BadRequestException('分片不存在或已过期');
    const buffers: Buffer[] = [];
    for (const index of indexes) {
      buffers.push(await fs.readFile(path.join(dir, String(index))));
    }
    const merged = Buffer.concat(buffers);
    const mime = this.resolveMimeByFilename(filename);
    const result = await this.upload(
      { buffer: merged, originalname: filename, mimetype: mime, size: merged.length },
      user,
    );
    await this.clearChunkDir(dir);
    return result;
  }

  /**
   * 分页查询媒体库。
   * @param query 查询条件
   */
  async list(query: QueryMediaDto) {
    const params = parsePagination(query.page, query.pageSize);
    const where: Prisma.MediaWhereInput = { deletedAt: null };
    if (query.type) where.type = query.type;
    if (query.folder) where.folder = query.folder;
    if (query.keyword) {
      where.OR = [{ name: { contains: query.keyword } }, { url: { contains: query.keyword } }];
    }
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.media.count({ where }),
      this.prisma.media.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: params.skip,
        take: params.take,
      }),
    ]);
    return buildPageResult(
      total,
      rows.map((row) => this.toView(row)),
      params,
    );
  }

  /**
   * 更新媒体元信息（名称、目录、标签、版权）。
   * @param id 媒体 id
   * @param dto 更新内容
   */
  async update(id: string, dto: UpdateMediaDto) {
    await this.ensureExists(id);
    const record = await this.prisma.media.update({
      where: { id },
      data: {
        name: dto.name,
        folder: dto.folder,
        tags: dto.tags === undefined ? undefined : stringifyJson(dto.tags),
        copyright: dto.copyright,
      },
    });
    return this.toView(record);
  }

  /**
   * 软删除媒体（存在引用时返回 409）。
   * @param id 媒体 id
   */
  async remove(id: string) {
    await this.ensureExists(id);
    const refCount = await this.prisma.mediaReference.count({ where: { mediaId: id } });
    if (refCount > 0) {
      throw new ConflictException(`该媒体已被 ${refCount} 处引用，请先解除引用后再删除`);
    }
    await this.prisma.media.update({ where: { id }, data: { deletedAt: new Date() } });
    return { success: true };
  }

  /**
   * 查询媒体引用列表。
   * @param id 媒体 id
   */
  async refs(id: string) {
    await this.ensureExists(id);
    const list = await this.prisma.mediaReference.findMany({
      where: { mediaId: id },
      orderBy: { id: 'desc' },
    });
    return { total: list.length, list };
  }

  /**
   * 媒体统计：按类型汇总数量与总大小，并附带存储目录用量。
   */
  async stats() {
    const groups = await this.prisma.media.groupBy({
      by: ['type'],
      where: { deletedAt: null },
      _count: { _all: true },
      _sum: { size: true },
    });
    const byType = groups.map((group) => ({
      type: group.type,
      count: group._count._all,
      size: group._sum.size ?? 0,
    }));
    const total = byType.reduce(
      (acc, item) => ({ count: acc.count + item.count, size: acc.size + item.size }),
      { count: 0, size: 0 },
    );
    return { total, byType, storage: await this.storage.usage() };
  }

  /**
   * 同步内容对媒体的引用：解析正文中的 /uploads 地址，事务内重建该内容的引用记录。
   * @param contentId 内容 id
   * @param html 正文 HTML（可为空）
   * @returns 引用到的媒体数量
   */
  async syncReferences(contentId: string, html: string | null): Promise<number> {
    const urls = this.extractUploadUrls(html);
    const mediaIds: string[] = [];
    if (urls.length) {
      const rows = await this.prisma.media.findMany({
        where: { url: { in: urls }, deletedAt: null },
        select: { id: true },
      });
      rows.forEach((row) => mediaIds.push(row.id));
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.mediaReference.deleteMany({ where: { refType: REF_TYPE_CONTENT, refId: contentId } });
      if (mediaIds.length) {
        await tx.mediaReference.createMany({
          data: mediaIds.map((mediaId) => ({ mediaId, refType: REF_TYPE_CONTENT, refId: contentId })),
        });
      }
    });
    return mediaIds.length;
  }

  /** 校验媒体存在（过滤软删除） */
  private async ensureExists(id: string) {
    const media = await this.prisma.media.findFirst({ where: { id, deletedAt: null } });
    if (!media) throw new NotFoundException('媒体不存在');
    return media;
  }

  /** 媒体记录转对外结构（解析 tags 与 meta） */
  private toView(media: {
    id: string;
    name: string;
    type: string;
    url: string;
    size: number;
    mimeType: string | null;
    folder: string | null;
    tags: string | null;
    copyright: string | null;
    meta: string | null;
    createdBy: string;
    createdAt: Date;
    deletedAt: Date | null;
  }) {
    return {
      ...media,
      tags: parseJson<string[]>(media.tags, []),
      meta: parseJson<Record<string, unknown>>(media.meta, {}),
    };
  }

  /**
   * 校验文件大小不超过 upload.maxSize。
   * @param size 文件字节数
   */
  private assertSize(size: number): void {
    const maxSize = this.config.get<number>('upload.maxSize') ?? 10 * 1024 * 1024;
    if (size > maxSize) {
      throw new BadRequestException(`文件大小超过限制（最大 ${Math.floor(maxSize / 1024 / 1024)}MB）`);
    }
  }

  /**
   * 校验 MIME 是否在上传白名单内（支持 image/* 形式的通配）。
   * 白名单优先取 SystemConfig 的 upload.allowedMime，其次取环境配置。
   * @param mime 文件 MIME
   */
  private async assertMimeAllowed(mime: string): Promise<void> {
    const allowed = await this.loadAllowedMime();
    if (!allowed.length) return;
    const matched = allowed.some((item) => {
      const rule = item.toLowerCase();
      if (rule === '*/*' || rule === mime) return true;
      if (rule.endsWith('/*')) return mime.startsWith(rule.slice(0, rule.length - 1));
      return false;
    });
    if (!matched) throw new BadRequestException(`不支持的文件类型：${mime || '未知'}`);
  }

  /** 读取 MIME 白名单 */
  private async loadAllowedMime(): Promise<string[]> {
    const configRow = await this.prisma.systemConfig.findUnique({ where: { key: 'upload.allowedMime' } });
    if (configRow?.value) {
      return configRow.value
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);
    }
    return this.config.get<string[]>('upload.allowedMime') ?? [];
  }

  /**
   * 图片魔数校验：只接受 JPEG/PNG/GIF/WEBP，内容不匹配抛 400。
   * @param buffer 文件内容
   * @param mime 声明的 MIME
   */
  private assertImageMagic(buffer: Buffer, mime: string): void {
    if (!this.detectImageFormat(buffer)) {
      throw new BadRequestException(`图片内容校验失败，与声明的类型不匹配：${mime || '未知'}`);
    }
  }

  /**
   * 探测图片真实格式。
   * @param buffer 文件内容
   */
  private detectImageFormat(buffer: Buffer): 'jpeg' | 'png' | 'gif' | 'webp' | null {
    if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpeg';
    if (buffer.length >= 4 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
      return 'png';
    }
    if (buffer.length >= 4 && buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x38) {
      return 'gif';
    }
    if (
      buffer.length >= 12 &&
      buffer.toString('ascii', 0, 4) === 'RIFF' &&
      buffer.toString('ascii', 8, 12) === 'WEBP'
    ) {
      return 'webp';
    }
    return null;
  }

  /**
   * 图片压缩：最长边限制 2560、按 EXIF 方向自动旋转、不强制转换格式；
   * withMetadata 保留 ICC 并写入无方向标记，剥离 EXIF 其余元数据。
   * @param input 原始图片内容
   * @param filename 原始文件名（仅用于错误提示）
   */
  private async compressImage(input: Buffer, filename: string): Promise<{ buffer: Buffer; width: number; height: number }> {
    try {
      const { data, info } = await sharp(input)
        .rotate()
        .resize({ width: MAX_IMAGE_EDGE, height: MAX_IMAGE_EDGE, fit: 'inside', withoutEnlargement: true })
        .withMetadata({ orientation: undefined })
        .toBuffer({ resolveWithObject: true });
      return { buffer: data, width: info.width ?? 0, height: info.height ?? 0 };
    } catch (error) {
      this.logger.warn(`图片处理失败：${filename}（${(error as Error).message}）`);
      throw new BadRequestException('图片处理失败，请检查文件是否损坏');
    }
  }

  /** 读取水印配置，未启用或无文字时返回 null */
  private async getWatermarkText(): Promise<string | null> {
    const rows = await this.prisma.systemConfig.findMany({
      where: { key: { in: ['watermark.enabled', 'watermark.text'] } },
    });
    const map = new Map(rows.map((row) => [row.key, row.value]));
    const enabled = (map.get('watermark.enabled') ?? '').trim().toLowerCase() === 'true';
    const text = (map.get('watermark.text') ?? '').trim();
    if (!enabled || !text) return null;
    return text;
  }

  /**
   * 在右下角叠加文字水印，失败时忽略水印返回原图。
   * @param input 图片内容
   * @param text 水印文字
   */
  private async applyWatermark(input: Buffer, text: string): Promise<Buffer> {
    try {
      const image = sharp(input);
      const meta = await image.metadata();
      const width = meta.width ?? 0;
      const height = meta.height ?? 0;
      if (!width || !height) return input;
      const fontSize = Math.max(14, Math.round(Math.min(width, height) / 32));
      const padding = Math.max(8, Math.round(fontSize * 0.6));
      const boxWidth = Math.min(width, Math.round(text.length * fontSize * 1.1) + padding * 2);
      const boxHeight = fontSize + padding * 2;
      const content = this.escapeXml(text);
      const svg = [
        `<svg xmlns="http://www.w3.org/2000/svg" width="${boxWidth}" height="${boxHeight}">`,
        `<text x="${boxWidth - padding}" y="${boxHeight - padding}" font-family="sans-serif"`,
        ` font-size="${fontSize}" fill="rgba(255,255,255,0.65)" text-anchor="end">${content}</text>`,
        '</svg>',
      ].join('');
      return await image.composite([{ input: Buffer.from(svg), gravity: 'southeast' }]).toBuffer();
    } catch (error) {
      this.logger.warn(`水印叠加失败，已忽略水印：${(error as Error).message}`);
      return input;
    }
  }

  /**
   * 转义 XML 特殊字符，避免水印 SVG 解析失败。
   * @param text 原始文本
   */
  private escapeXml(text: string): string {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  /** 分片临时目录绝对路径 */
  private chunkDir(uploadId: string): string {
    return path.join(this.storage.activeRoot(), CHUNK_DIR_NAME, uploadId);
  }

  /**
   * 清理分片临时目录（失败仅记录日志）。
   * @param dir 临时目录
   */
  private async clearChunkDir(dir: string): Promise<void> {
    try {
      await fs.rm(dir, { recursive: true, force: true });
    } catch (error) {
      this.logger.warn(`清理分片目录失败：${dir}（${(error as Error).message}）`);
    }
  }

  /**
   * 校验上传会话标识，防止目录穿越。
   * @param uploadId 上传会话标识
   */
  private assertUploadId(uploadId: string): void {
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(uploadId ?? '')) {
      throw new BadRequestException('上传会话标识不合法');
    }
  }

  /**
   * 从 HTML 中提取以 /uploads/ 开头的 src/href 地址（去重、去查询串）。
   * @param html 正文 HTML
   */
  private extractUploadUrls(html: string | null): string[] {
    if (!html) return [];
    const urls = new Set<string>();
    const attrRegex = /(?:src|href)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
    let match: RegExpExecArray | null = attrRegex.exec(html);
    while (match !== null) {
      const raw = (match[1] ?? match[2] ?? '').trim();
      const normalized = raw.split('#')[0].split('?')[0];
      if (normalized.startsWith('/uploads/')) urls.add(normalized);
      match = attrRegex.exec(html);
    }
    return [...urls];
  }

  /**
   * 依据文件名后缀推断 MIME，无法识别时返回空串。
   * @param filename 文件名
   */
  private resolveMimeByFilename(filename: string): string {
    const ext = path.extname(filename ?? '').replace('.', '').toLowerCase();
    return EXT_MIME_MAP[ext] ?? '';
  }
}
