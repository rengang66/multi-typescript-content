/** 允许上传的 MIME 白名单 -> 媒体类型 */
const MIME_TYPE_MAP: Record<string, 'IMAGE' | 'VIDEO' | 'AUDIO' | 'DOCUMENT'> = {
  'image/jpeg': 'IMAGE',
  'image/png': 'IMAGE',
  'image/gif': 'IMAGE',
  'image/webp': 'IMAGE',
  'image/svg+xml': 'IMAGE',
  'image/avif': 'IMAGE',
  'video/mp4': 'VIDEO',
  'video/webm': 'VIDEO',
  'video/quicktime': 'VIDEO',
  'audio/mpeg': 'AUDIO',
  'audio/wav': 'AUDIO',
  'audio/ogg': 'AUDIO',
  'application/pdf': 'DOCUMENT',
  'application/msword': 'DOCUMENT',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'DOCUMENT',
  'application/vnd.ms-excel': 'DOCUMENT',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'DOCUMENT',
  'text/plain': 'DOCUMENT',
  'application/zip': 'DOCUMENT',
};

/** MIME -> 文件扩展名（用于落盘存储 key） */
export const MIME_EXTENSION_MAP: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
  'image/avif': 'avif',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
  'audio/ogg': 'ogg',
  'application/pdf': 'pdf',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'text/plain': 'txt',
  'application/zip': 'zip',
};

/**
 * 判断 MIME 是否在白名单内。
 * @param mime 文件 MIME
 */
export function isMimeAllowed(mime: string | undefined): boolean {
  return Boolean(mime && MIME_TYPE_MAP[mime]);
}

/**
 * 由 MIME 推导媒体类型。
 * @param mime 文件 MIME
 */
export function resolveMediaType(mime: string): 'IMAGE' | 'VIDEO' | 'AUDIO' | 'DOCUMENT' {
  return MIME_TYPE_MAP[mime] ?? 'DOCUMENT';
}

/**
 * 根据 MIME 与文件名生成存储扩展名。
 * @param mime 文件 MIME
 * @param fileName 原始文件名
 */
export function resolveExtension(mime: string, fileName: string): string {
  const fromMime = MIME_EXTENSION_MAP[mime];
  if (fromMime) return fromMime;
  const dot = fileName.lastIndexOf('.');
  return dot >= 0 ? fileName.slice(dot + 1).toLowerCase() : 'bin';
}

/**
 * 支持缩略图处理的图片类型。
 * @param mime 文件 MIME
 */
export function isThumbnailable(mime: string): boolean {
  return ['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(mime);
}
