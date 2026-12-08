import sanitizeHtml from 'sanitize-html';

/** 富文本白名单：保留 data-media-id 以便媒体引用同步 */
export function sanitizeRichText(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: [
      'p',
      'br',
      'div',
      'span',
      'strong',
      'b',
      'em',
      'i',
      'u',
      's',
      'h1',
      'h2',
      'h3',
      'h4',
      'h5',
      'h6',
      'ul',
      'ol',
      'li',
      'blockquote',
      'pre',
      'code',
      'a',
      'img',
      'figure',
      'figcaption',
      'table',
      'thead',
      'tbody',
      'tr',
      'th',
      'td',
      'video',
      'source',
      'iframe',
      'hr',
    ],
    allowedAttributes: {
      '*': ['style', 'class'],
      a: ['href', 'title', 'target', 'rel'],
      img: ['src', 'alt', 'title', 'width', 'height', 'data-media-id', 'loading'],
      video: ['src', 'controls', 'poster', 'width', 'height', 'data-media-id'],
      source: ['src', 'type'],
      iframe: ['src', 'width', 'height', 'allowfullscreen', 'frameborder'],
      td: ['colspan', 'rowspan'],
      th: ['colspan', 'rowspan'],
    },
    allowedSchemes: ['http', 'https', 'data', 'mailto', 'tel'],
    transformTags: {
      // 外链统一加 noopener，避免 tabnabbing
      a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer' }),
    },
  });
}

/**
 * 提取富文本中引用的媒体 id（data-media-id 属性）。
 * @param html 富文本
 * @returns 去重后的媒体 id 列表
 */
export function extractMediaIds(html: string | null | undefined): string[] {
  if (!html) return [];
  const ids = new Set<string>();
  const regex = /data-media-id=["']([^"']+)["']/g;
  let match = regex.exec(html);
  while (match) {
    ids.add(match[1]);
    match = regex.exec(html);
  }
  return Array.from(ids);
}

/**
 * 去除 HTML 标签（用于摘要与全文检索文本）。
 * @param html 富文本
 */
export function stripHtml(html: string | null | undefined): string {
  if (!html) return '';
  return sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} }).replace(/\s+/g, ' ').trim();
}
