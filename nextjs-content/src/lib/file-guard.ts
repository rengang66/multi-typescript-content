import { ValidationError } from './errors'

export type FileKind = 'image' | 'video' | 'doc'

export interface VerifiedFile {
  mime: string
  ext: string
  kind: FileKind
}

/** MIME 白名单（kind 用于匹配大小限制） */
const ALLOWED: Record<string, { kind: FileKind; exts: string[] }> = {
  'image/jpeg': { kind: 'image', exts: ['jpg', 'jpeg'] },
  'image/png': { kind: 'image', exts: ['png'] },
  'image/gif': { kind: 'image', exts: ['gif'] },
  'image/webp': { kind: 'image', exts: ['webp'] },
  'video/mp4': { kind: 'video', exts: ['mp4'] },
  'video/webm': { kind: 'video', exts: ['webm'] },
  'application/pdf': { kind: 'doc', exts: ['pdf'] }
}

/**
 * 通过 magic number 识别真实文件类型，防止伪造扩展名
 * @param buffer 文件内容（至少前 16 字节）
 */
export function detectMime(buffer: Buffer): string | null {
  if (buffer.length < 4) return null
  const hex = buffer.subarray(0, 12).toString('hex')
  if (hex.startsWith('ffd8ff')) return 'image/jpeg'
  if (hex.startsWith('89504e47')) return 'image/png'
  if (hex.startsWith('47494638')) return 'image/gif'
  if (hex.startsWith('52494646') && buffer.subarray(8, 12).toString('ascii') === 'WEBP') return 'image/webp'
  if (buffer.subarray(4, 8).toString('ascii') === 'ftyp') return 'video/mp4'
  if (hex.startsWith('1a45dfa3')) return 'video/webm'
  if (buffer.subarray(0, 4).toString('ascii') === '%PDF') return 'application/pdf'
  return null
}

/** 根据 MIME 推断标准扩展名 */
export function extFromMime(mime: string): string {
  return ALLOWED[mime]?.exts[0] ?? 'bin'
}

/** 获取文件类别（决定大小上限） */
export function kindOfMime(mime: string): FileKind | null {
  return ALLOWED[mime]?.kind ?? null
}

/**
 * 校验上传文件：MIME 白名单 + magic number + 大小
 * @param buffer 文件二进制
 * @param originalName 原始文件名
 * @param limitsMb 各类别大小上限（MB）
 */
export function verifyUpload(
  buffer: Buffer,
  originalName: string,
  limitsMb: Record<FileKind, number>
): VerifiedFile {
  if (buffer.length === 0) throw new ValidationError('文件内容为空')
  const mime = detectMime(buffer)
  if (!mime) throw new ValidationError('不支持的文件类型（magic number 校验失败）')
  const entry = ALLOWED[mime]
  if (!entry) throw new ValidationError('不支持的文件类型')

  const ext = (originalName.split('.').pop() ?? '').toLowerCase()
  if (ext && !entry.exts.includes(ext)) {
    throw new ValidationError(`文件扩展名 .${ext} 与真实类型 ${mime} 不一致`)
  }
  const limitMb = limitsMb[entry.kind]
  if (buffer.length > limitMb * 1024 * 1024) {
    throw new ValidationError(`文件超过 ${limitMb}MB 上限`)
  }
  return { mime, ext: entry.exts[0], kind: entry.kind }
}
