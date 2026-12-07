import { MEDIA_TYPE } from '../constants/status';

/**
 * 依据 MIME 与文件名推断媒体类型。
 * @param mime MIME 类型
 * @param filename 原始文件名
 */
export function guessMediaType(mime: string | undefined, filename: string): string {
  const mimeText = (mime ?? '').toLowerCase();
  if (mimeText.startsWith('image/')) return MEDIA_TYPE.IMAGE;
  if (mimeText.startsWith('video/')) return MEDIA_TYPE.VIDEO;
  if (mimeText.startsWith('audio/')) return MEDIA_TYPE.AUDIO;
  const ext = filename.split('.').pop()?.toLowerCase() ?? '';
  if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg'].includes(ext)) return MEDIA_TYPE.IMAGE;
  if (['mp4', 'mov', 'webm', 'avi'].includes(ext)) return MEDIA_TYPE.VIDEO;
  if (['mp3', 'wav', 'ogg', 'aac'].includes(ext)) return MEDIA_TYPE.AUDIO;
  return MEDIA_TYPE.DOC;
}
