import fs from 'node:fs/promises';
import path from 'node:path';
import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { fromBuffer } from 'file-type';
import PQueue from 'p-queue';
import sharp from 'sharp';
import {
  BusinessException,
  bizError,
  ensureDir,
  isMimeAllowed,
  isThumbnailable,
  pageArgs,
  pageResult,
  resolveExtension,
  resolveMediaType,
  resolveRuntimePath,
  randomToken,
  type PageQuery,
} from '../../common/src';
import { CONFIG_KEYS, SystemConfigService } from '../../config/src';
import type { ImageAuditAdapter } from './audit/image-audit.adapter';
import { MEDIA_ERRORS } from './media.constants';
import { MediaPrismaService } from './prisma/media.prisma.service';
import { LocalDiskAdapter } from './storage/local-disk.adapter';

/** 上传文件最小形状（Express.Multer.File 的子集） */
export interface UploadFileInput {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  size: number;
}

/**
 * 媒体服务：上传校验、分片合并、缩略图、引用保护与文件夹管理。
 */
@Injectable()
export class MediaService implements OnModuleInit {
  private readonly logger = new Logger(MediaService.name);
  private readonly storage: LocalDiskAdapter;
  private readonly thumbnailQueue = new PQueue({ concurrency: 2 });

  constructor(
    private readonly prisma: MediaPrismaService,
    private readonly config: SystemConfigService,
    @Inject('IMAGE_AUDIT_ADAPTER') private readonly auditAdapter: ImageAuditAdapter,
  ) {
    this.storage = new LocalDiskAdapter(resolveRuntimePath('MEDIA_ROOT', 'data/media'));
  }

  /** 初始化媒体目录 */
  async onModuleInit(): Promise<void> {
    await this.storage.ensureRoot();
  }

  /**
   * 小文件直传：MIME 白名单 + 魔数校验 + 大小限制。
   * @param file 上传文件
   * @param folderId 文件夹
   */
  async upload(file: UploadFileInput, folderId?: string) {
    const maxSize = this.config.getNumber(CONFIG_KEYS.uploadMaxSize, 5 * 1024 * 1024);
    if (file.size > maxSize) {
      throw new BusinessException(MEDIA_ERRORS.FILE_TOO_LARGE, 'error.media.fileTooLarge', 400, {
        maxSize,
        size: file.size,
      });
    }
    const mime = await this.validateMime(file);
    return this.persist(file.buffer, file.originalname, mime, file.size, folderId);
  }

  /**
   * 初始化分片上传会话。
   * @param input 会话信息
   */
  async initChunk(input: { fileName: string; size: number; totalChunks: number; mimeType?: string; folderId?: string }) {
    const session = await this.prisma.write(() =>
      this.prisma.uploadSession.create({
        data: {
          fileName: input.fileName,
          size: input.size,
          totalChunks: input.totalChunks,
          mimeType: input.mimeType ?? null,
          folderId: input.folderId ?? null,
        },
      }),
    );
    await ensureDir(path.join(resolveRuntimePath('MEDIA_ROOT', 'data/media'), '.chunks', session.id));
    return { uploadId: session.id };
  }

  /**
   * 保存单个分片（可断点续传，重复 index 覆盖）。
   * @param uploadId 会话 id
   * @param index 分片序号
   * @param buffer 分片内容
   */
  async saveChunk(uploadId: string, index: number, buffer: Buffer) {
    const session = await this.prisma.uploadSession.findUnique({ where: { id: uploadId } });
    if (!session) throw bizError.notFound('error.media.uploadNotFound');
    if (index < 0 || index >= session.totalChunks) throw bizError.badRequest('error.media.chunkIndexInvalid');

    const chunkDir = path.join(resolveRuntimePath('MEDIA_ROOT', 'data/media'), '.chunks', uploadId);
    await ensureDir(chunkDir);
    const chunkPath = path.join(chunkDir, `${index}.part`);
    await fs.writeFile(chunkPath, buffer);

    await this.prisma.write(() =>
      this.prisma.uploadChunk.upsert({
        where: { uploadId_index: { uploadId, index } },
        create: { uploadId, index, size: buffer.length, path: chunkPath },
        update: { size: buffer.length, path: chunkPath },
      }),
    );
    return { received: index };
  }

  /**
   * 合并分片并生成媒体记录。
   * @param uploadId 会话 id
   * @param folderId 文件夹（覆盖会话值）
   */
  async completeChunk(uploadId: string, folderId?: string) {
    const session = await this.prisma.uploadSession.findUnique({ where: { id: uploadId } });
    if (!session) throw bizError.notFound('error.media.uploadNotFound');
    const chunks = await this.prisma.uploadChunk.findMany({ where: { uploadId }, orderBy: { index: 'asc' } });
    if (chunks.length !== session.totalChunks) {
      throw new BusinessException(MEDIA_ERRORS.CHUNK_INCOMPLETE, 'error.media.chunkIncomplete', 400, {
        received: chunks.length,
        totalChunks: session.totalChunks,
      });
    }

    const buffers: Buffer[] = [];
    for (const chunk of chunks) buffers.push(await fs.readFile(chunk.path));
    const merged = Buffer.concat(buffers);
    const mime = await this.validateMime({
      buffer: merged,
      originalname: session.fileName,
      mimetype: session.mimeType ?? 'application/octet-stream',
      size: merged.length,
    });
    const media = await this.persist(merged, session.fileName, mime, merged.length, folderId ?? session.folderId ?? undefined);

    await this.prisma.write(async () => {
      await this.prisma.uploadChunk.deleteMany({ where: { uploadId } });
      await this.prisma.uploadSession.delete({ where: { id: uploadId } });
    });
    await fs.rm(path.join(resolveRuntimePath('MEDIA_ROOT', 'data/media'), '.chunks', uploadId), {
      recursive: true,
      force: true,
    });
    return media;
  }

  /**
   * 媒体分页列表。
   * @param query 过滤条件
   */
  async list(query: PageQuery & { type?: string; folderId?: string }) {
    const where = {
      ...(query.type ? { type: query.type } : {}),
      ...(query.folderId ? { folderId: query.folderId } : {}),
    };
    const [list, total] = await Promise.all([
      this.prisma.media.findMany({ where, orderBy: { createdAt: 'desc' }, ...pageArgs(query) }),
      this.prisma.media.count({ where }),
    ]);
    return pageResult(list, total, query);
  }

  /**
   * 媒体详情。
   * @param id 媒体 id
   */
  async detail(id: string) {
    const media = await this.prisma.media.findUnique({ where: { id } });
    if (!media) throw bizError.notFound('error.media.notFound');
    return media;
  }

  /**
   * 删除媒体（存在引用时 409 + 引用列表）。
   * @param id 媒体 id
   */
  async remove(id: string) {
    const media = await this.detail(id);
    const references = await this.prisma.mediaReference.findMany({ where: { mediaId: id } });
    if (references.length > 0) {
      throw new BusinessException(MEDIA_ERRORS.MEDIA_IN_USE, 'error.media.inUse', 409, {
        references,
      });
    }
    await this.storage.delete(media.storageKey);
    if (media.thumbUrl) await this.storage.delete(media.thumbUrl.replace('/files/', ''));
    await this.prisma.write(() => this.prisma.media.delete({ where: { id } }));
    return { success: true };
  }

  /**
   * 裁剪图片（覆盖原文件）。
   * @param id 媒体 id
   * @param input 裁剪参数
   */
  async crop(id: string, input: { width: number; height: number; left?: number; top?: number }) {
    const media = await this.detail(id);
    if (!media.mimeType.startsWith('image/')) throw bizError.badRequest('error.media.notImage');
    const filePath = this.storage.absolutePath(media.storageKey);
    const output = await sharp(filePath)
      .extract({ width: input.width, height: input.height, left: input.left ?? 0, top: input.top ?? 0 })
      .toBuffer();
    await fs.writeFile(filePath, output);
    await this.prisma.write(() =>
      this.prisma.media.update({ where: { id }, data: { size: output.length, width: input.width, height: input.height } }),
    );
    await this.enqueueThumbnail(id, media.storageKey);
    return { success: true };
  }

  /**
   * 同步内容对媒体的引用（幂等）。
   * @param refType 引用类型
   * @param refId 引用 id
   * @param mediaIds 媒体 id 列表
   */
  async syncReferences(refType: string, refId: string, mediaIds: string[]) {
    const unique = Array.from(new Set(mediaIds.filter(Boolean)));
    if (unique.length > 0) {
      const existing = await this.prisma.media.findMany({ where: { id: { in: unique } }, select: { id: true } });
      const missing = unique.filter((id) => !existing.some((item) => item.id === id));
      if (missing.length > 0) this.logger.warn(`忽略不存在的媒体引用：${missing.join(',')}`);
    }
    await this.prisma.write(async () => {
      await this.prisma.mediaReference.deleteMany({ where: { refType, refId } });
      if (unique.length > 0) {
        await this.prisma.mediaReference.createMany({
          data: unique.map((mediaId) => ({ mediaId, refType, refId })),
        });
      }
    });
    return { success: true, count: unique.length };
  }

  /**
   * 监听内容保存后的引用同步事件。
   * @param payload 事件负载
   */
  @OnEvent('media.references.sync')
  async onReferencesSync(payload: { refType: string; refId: string; mediaIds: string[] }): Promise<void> {
    await this.syncReferences(payload.refType, payload.refId, payload.mediaIds).catch((error) =>
      this.logger.warn(`同步媒体引用失败：${(error as Error).message}`),
    );
  }

  /** 文件夹树 */
  async folderTree() {
    const folders = await this.prisma.folder.findMany({ orderBy: { createdAt: 'asc' } });
    const build = (parentId: string | null): unknown[] =>
      folders
        .filter((folder) => (folder.parentId ?? null) === parentId)
        .map((folder) => ({ ...folder, children: build(folder.id) }));
    return build(null);
  }

  /**
   * 创建文件夹（物化路径）。
   * @param input 文件夹信息
   */
  async createFolder(input: { name: string; parentId?: string }) {
    const parent = input.parentId ? await this.prisma.folder.findUnique({ where: { id: input.parentId } }) : null;
    if (input.parentId && !parent) throw bizError.notFound('error.media.folderNotFound');
    const created = await this.prisma.write(() =>
      this.prisma.folder.create({ data: { name: input.name, parentId: input.parentId ?? null, path: '' } }),
    );
    const folderPath = parent ? `${parent.path}/${created.id}` : `/${created.id}`;
    await this.prisma.write(() => this.prisma.folder.update({ where: { id: created.id }, data: { path: folderPath } }));
    return { id: created.id, path: folderPath };
  }

  /**
   * 校验 MIME 白名单与魔数一致性。
   * @param file 文件
   * @returns 最终 MIME
   */
  private async validateMime(file: UploadFileInput): Promise<string> {
    if (!isMimeAllowed(file.mimetype)) {
      throw new BusinessException(MEDIA_ERRORS.MIME_NOT_ALLOWED, 'error.media.mimeNotAllowed', 400, {
        mime: file.mimetype,
      });
    }
    const detected = await fromBuffer(file.buffer);
    if (detected && isMimeAllowed(detected.mime) && detected.mime !== file.mimetype) {
      // 允许 jpeg/png 等声明微小差异，但拒绝脚本伪装
      const family = detected.mime.split('/')[0];
      if (family !== file.mimetype.split('/')[0]) {
        throw new BusinessException(MEDIA_ERRORS.MAGIC_MISMATCH, 'error.media.magicMismatch', 400, {
          detected: detected.mime,
          declared: file.mimetype,
        });
      }
    }
    return detected && isMimeAllowed(detected.mime) ? detected.mime : file.mimetype;
  }

  /**
   * 落盘并写入媒体记录，异步生成缩略图。
   * @param buffer 文件内容
   * @param originalName 原始文件名
   * @param mime MIME
   * @param size 大小
   * @param folderId 文件夹
   */
  private async persist(buffer: Buffer, originalName: string, mime: string, size: number, folderId?: string) {
    const now = new Date();
    const extension = resolveExtension(mime, originalName);
    const key = `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}/${randomToken(12)}.${extension}`;
    const { url } = await this.storage.put(key, buffer, { mime, size });

    const media = await this.prisma.write(() =>
      this.prisma.media.create({
        data: {
          name: originalName,
          type: resolveMediaType(mime),
          mimeType: mime,
          size,
          url,
          storageKey: key,
          storageDriver: this.storage.driver,
          folderId: folderId ?? null,
          auditStatus: 'PENDING',
        },
      }),
    );

    const auditStatus = await this.auditAdapter.audit({ id: media.id, url: media.url, mimeType: media.mimeType });
    await this.prisma.write(() => this.prisma.media.update({ where: { id: media.id }, data: { auditStatus } }));

    if (isThumbnailable(mime)) await this.enqueueThumbnail(media.id, key, buffer);
    return this.detail(media.id);
  }

  /**
   * 异步入队生成缩略图（失败不影响原图可用）。
   * @param mediaId 媒体 id
   * @param key 存储键
   * @param buffer 可选原始内容
   */
  private async enqueueThumbnail(mediaId: string, key: string, buffer?: Buffer): Promise<void> {
    void this.thumbnailQueue.add(async () => {
      try {
        const input = buffer ?? (await fs.readFile(this.storage.absolutePath(key)));
        const image = sharp(input);
        const metadata = await image.metadata();
        let pipeline = sharp(input).resize({ width: 320, withoutEnlargement: true });

        if (this.config.getBoolean(CONFIG_KEYS.watermarkEnabled, false)) {
          const text = this.config.get(CONFIG_KEYS.watermarkText, 'CMS');
          const svg = `<svg width="200" height="40"><text x="0" y="28" font-size="24" fill="rgba(255,255,255,0.6)">${text}</text></svg>`;
          pipeline = pipeline.composite([{ input: Buffer.from(svg), gravity: 'southeast' }]);
        }

        const thumbBuffer = await pipeline.webp({ quality: 80 }).toBuffer();
        const thumbKey = key.replace(/\.[^./]+$/, '') + '-thumb.webp';
        const { url } = await this.storage.put(thumbKey, thumbBuffer, { mime: 'image/webp', size: thumbBuffer.length });
        await this.prisma.write(() =>
          this.prisma.media.update({
            where: { id: mediaId },
            data: { thumbUrl: url, width: metadata.width ?? null, height: metadata.height ?? null },
          }),
        );
      } catch (error) {
        this.logger.warn(`缩略图生成失败：${mediaId} ${(error as Error).message}`);
      }
    });
  }
}
