import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'crypto';
import { Dirent, promises as fs } from 'fs';
import * as path from 'path';
import { StorageAdapter, StorageFileInput, StorageSaveResult, StorageUsage } from './storage.adapter';

/** 静态资源访问前缀，与 Nginx / main.ts 的 static 挂载保持一致 */
const URL_PREFIX = '/uploads';

/** 文件名无扩展名时按 MIME 兜底推断扩展名 */
const MIME_EXT_MAP: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/gif': '.gif',
  'image/webp': '.webp',
  'image/bmp': '.bmp',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/quicktime': '.mov',
  'audio/mpeg': '.mp3',
  'audio/wav': '.wav',
  'audio/ogg': '.ogg',
  'application/pdf': '.pdf',
};

/**
 * 本地磁盘存储实现：按 yyyy/MM 归档，文件名随机化，URL 以 /uploads 开头。
 */
@Injectable()
export class LocalStorageAdapter implements StorageAdapter {
  private readonly logger = new Logger(LocalStorageAdapter.name);
  /** 存储根目录绝对路径 */
  private readonly root: string;

  constructor(private readonly config: ConfigService) {
    this.root = path.resolve(process.cwd(), this.config.get<string>('upload.dir') || 'uploads');
  }

  /**
   * 保存文件到 uploads/yyyy/MM/，文件名使用 16 字节随机串 + 扩展名。
   * @param file 文件内容
   * @param folder 目标子目录，缺省按年月归档
   */
  async save(file: StorageFileInput, folder?: string): Promise<StorageSaveResult> {
    const subFolder = this.normalizeFolder(folder) || this.monthFolder();
    const dir = path.join(this.root, subFolder);
    await fs.mkdir(dir, { recursive: true });
    const filename = `${randomBytes(16).toString('hex')}${this.resolveExtension(file)}`;
    const target = path.join(dir, filename);
    await fs.writeFile(target, file.buffer);
    return {
      url: `${URL_PREFIX}/${subFolder.split(path.sep).join('/')}/${filename}`,
      path: target,
      size: file.buffer.length,
    };
  }

  /**
   * 删除文件：仅处理本适配器管理的 /uploads 地址，做目录穿越保护。
   * @param url 文件访问地址
   */
  async remove(url: string): Promise<void> {
    const relative = this.toRelativePath(url);
    if (!relative) {
      this.logger.warn(`忽略非本存储管理的文件地址：${url}`);
      return;
    }
    const target = path.resolve(this.root, relative);
    if (target !== this.root && !target.startsWith(`${this.root}${path.sep}`)) {
      this.logger.warn(`拒绝删除越界路径：${url}`);
      return;
    }
    try {
      await fs.unlink(target);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== 'ENOENT') {
        this.logger.warn(`删除文件失败：${url}（${(error as Error).message}）`);
      }
    }
  }

  /**
   * 递归统计文件数与总字节数，目录不存在时返回 0。
   */
  async usage(): Promise<StorageUsage> {
    const result: StorageUsage = { files: 0, bytes: 0 };
    const walk = async (dir: string): Promise<void> => {
      let entries: Dirent[];
      try {
        entries = await fs.readdir(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          await walk(full);
          continue;
        }
        if (!entry.isFile()) continue;
        try {
          const stat = await fs.stat(full);
          result.files += 1;
          result.bytes += stat.size;
        } catch {
          // 统计期间文件被删除时忽略
        }
      }
    };
    await walk(this.root);
    return result;
  }

  /** 返回存储根目录绝对路径 */
  activeRoot(): string {
    return this.root;
  }

  /**
   * 生成年月子目录（yyyy/MM）。
   */
  private monthFolder(): string {
    const now = new Date();
    const month = `${now.getMonth() + 1}`.padStart(2, '0');
    return `${now.getFullYear()}${path.sep}${month}`;
  }

  /**
   * 归一化子目录，剔除空段与 .. 段，避免越界写入。
   * @param folder 原始子目录
   */
  private normalizeFolder(folder?: string): string {
    if (!folder) return '';
    return folder
      .replace(/\\/g, '/')
      .split('/')
      .filter((segment) => segment && segment !== '.' && segment !== '..')
      .join(path.sep);
  }

  /**
   * 解析文件扩展名：优先取原文件名，其次按 MIME 兜底。
   * @param file 文件内容
   */
  private resolveExtension(file: StorageFileInput): string {
    const ext = path.extname(file.originalname ?? '').toLowerCase();
    if (/^\.[a-z0-9]{1,8}$/.test(ext)) return ext;
    return MIME_EXT_MAP[(file.mimeType ?? '').toLowerCase()] ?? '';
  }

  /**
   * 把访问地址转换为相对根目录的路径，非本存储地址返回 null。
   * @param url 文件访问地址
   */
  private toRelativePath(url: string): string | null {
    if (!url) return null;
    const withoutQuery = url.split('?')[0].split('#')[0];
    if (withoutQuery.startsWith(`${URL_PREFIX}/`)) {
      return withoutQuery.slice(URL_PREFIX.length + 1);
    }
    return null;
  }
}
