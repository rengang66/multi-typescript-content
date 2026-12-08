import { createReadStream, createWriteStream } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { Injectable, Logger } from '@nestjs/common';
import { ensureDir } from '../../../common/src';

/** 存储元信息 */
export interface StorageMeta {
  mime: string;
  size: number;
}

/**
 * 存储适配器接口：对象存储实现只需新增 Adapter 并注册。
 */
export interface StorageAdapter {
  readonly driver: string;
  put(key: string, data: Buffer, meta: StorageMeta): Promise<{ url: string }>;
  get(key: string): Promise<Readable>;
  delete(key: string): Promise<void>;
  getUrl(key: string): string;
}

/**
 * 本地磁盘存储：key -> 媒体根目录，url -> /files/<key>。
 */
@Injectable()
export class LocalDiskAdapter implements StorageAdapter {
  readonly driver = 'LOCAL';
  private readonly logger = new Logger(LocalDiskAdapter.name);

  /**
   * @param root 媒体根目录（绝对路径）
   */
  constructor(private readonly root: string) {}

  /**
   * 写入文件。
   * @param key 存储键
   * @param data 文件内容
   * @param _meta 元信息
   */
  async put(key: string, data: Buffer, _meta: StorageMeta): Promise<{ url: string }> {
    const filePath = path.join(this.root, key);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, data);
    return { url: this.getUrl(key) };
  }

  /**
   * 读取文件流。
   * @param key 存储键
   */
  async get(key: string): Promise<Readable> {
    return createReadStream(path.join(this.root, key));
  }

  /**
   * 删除文件（不存在时忽略）。
   * @param key 存储键
   */
  async delete(key: string): Promise<void> {
    try {
      await fs.unlink(path.join(this.root, key));
    } catch (error) {
      this.logger.warn(`删除文件失败：${key} ${(error as Error).message}`);
    }
  }

  /**
   * 生成对外 URL。
   * @param key 存储键
   */
  getUrl(key: string): string {
    return `/files/${key.replace(/\\/g, '/')}`;
  }

  /**
   * 绝对路径（供 sharp 处理与分片合并使用）。
   * @param key 存储键
   */
  absolutePath(key: string): string {
    return path.join(this.root, key);
  }

  /**
   * 确保媒体根目录存在。
   */
  async ensureRoot(): Promise<void> {
    ensureDir(this.root);
  }

  /**
   * 将输入流写入目标文件（分片合并）。
   * @param key 存储键
   * @param source 输入流
   */
  async writeStream(key: string, source: Readable): Promise<void> {
    const filePath = path.join(this.root, key);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await pipeline(source, createWriteStream(filePath));
  }
}
