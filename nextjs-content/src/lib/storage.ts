import { promises as fs } from 'node:fs'
import path from 'node:path'
import { ValidationError } from './errors'

export interface SavedFile {
  /** 可公开访问的 URL，如 /uploads/2026/12/abc.png */
  url: string
  /** 相对 uploads 的路径 */
  relativePath: string
}

/** 存储适配器接口：未来切换 OSS 只需实现该接口 */
export interface StorageAdapter {
  save(buffer: Buffer, ext: string, folder?: string): Promise<SavedFile>
  remove(url: string): Promise<void>
}

/** 本地磁盘存储适配器：public/uploads/{yyyy}/{MM}/{随机名}.{ext} */
export class LocalStorageAdapter implements StorageAdapter {
  private readonly root: string

  constructor(root = path.join(process.cwd(), 'public', 'uploads')) {
    this.root = root
  }

  async save(buffer: Buffer, ext: string, folder?: string): Promise<SavedFile> {
    const safeExt = ext.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'bin'
    const now = new Date()
    const yyyy = String(now.getFullYear())
    const mm = String(now.getMonth() + 1).padStart(2, '0')
    const dir = folder ? path.join(this.root, folder, yyyy, mm) : path.join(this.root, yyyy, mm)
    await fs.mkdir(dir, { recursive: true })
    const filename = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}.${safeExt}`
    await fs.writeFile(path.join(dir, filename), buffer)
    const relative = folder ? `${folder}/${yyyy}/${mm}/${filename}` : `${yyyy}/${mm}/${filename}`
    return { url: `/uploads/${relative}`, relativePath: relative }
  }

  async remove(url: string): Promise<void> {
    if (!url.startsWith('/uploads/')) return
    const relative = url.replace('/uploads/', '')
    const target = path.join(this.root, relative)
    if (!target.startsWith(this.root)) throw new ValidationError('非法文件路径')
    await fs.rm(target, { force: true })
  }
}

/** 全局存储实例 */
export const storage: StorageAdapter = new LocalStorageAdapter()
