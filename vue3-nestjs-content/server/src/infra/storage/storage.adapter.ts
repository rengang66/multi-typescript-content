/** 存储适配器注入 token */
export const STORAGE_ADAPTER = Symbol('STORAGE_ADAPTER');

/** 待保存的文件内容（由 multer memoryStorage 传入） */
export interface StorageFileInput {
  buffer: Buffer;
  originalname: string;
  mimeType?: string;
}

/** 文件保存结果 */
export interface StorageSaveResult {
  /** 可直接写入内容的访问地址，如 /uploads/2026/12/xxxx.jpg */
  url: string;
  /** 磁盘上的绝对路径 */
  path: string;
  /** 字节数 */
  size: number;
}

/** 存储用量统计 */
export interface StorageUsage {
  files: number;
  bytes: number;
}

/** 存储适配器接口：Local / OSS / COS / S3 等实现共用该契约 */
export interface StorageAdapter {
  /**
   * 保存文件到存储。
   * @param file 文件内容
   * @param folder 目标子目录，缺省按 yyyy/MM 归档
   */
  save(file: StorageFileInput, folder?: string): Promise<StorageSaveResult>;
  /**
   * 按访问地址删除文件（不存在时静默忽略）。
   * @param url 文件访问地址
   */
  remove(url: string): Promise<void>;
  /** 统计当前存储的用量 */
  usage(): Promise<StorageUsage>;
  /** 当前存储根目录（用于分片临时目录等本地场景） */
  activeRoot(): string;
}
