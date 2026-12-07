import sanitizeHtml from 'sanitize-html';

/** 富文本允许的标签白名单 */
const ALLOWED_TAGS = [
  ...sanitizeHtml.defaults.allowedTags,
  'img',
  'video',
  'audio',
  'source',
  'iframe',
  'figure',
  'figcaption',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
  'pre',
  'code',
  'span',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'hr',
];

/**
 * 清洗富文本，移除脚本、事件属性与危险协议。
 * @param html 原始 HTML
 */
export function sanitizeRichText(html: string | null | undefined): string | null {
  if (html === null || html === undefined) return null;
  return sanitizeHtml(html, {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: {
      '*': ['class', 'style', 'data-*'],
      a: ['href', 'target', 'rel', 'title'],
      img: ['src', 'alt', 'width', 'height', 'title'],
      iframe: ['src', 'width', 'height', 'allowfullscreen', 'frameborder', 'scrolling'],
      video: ['src', 'poster', 'controls', 'width', 'height'],
      audio: ['src', 'controls'],
      source: ['src', 'type'],
      td: ['colspan', 'rowspan'],
      th: ['colspan', 'rowspan'],
    },
    allowedSchemes: ['http', 'https', 'mailto', 'data'],
    allowedSchemesByTag: { img: ['http', 'https', 'data'], iframe: ['http', 'https'] },
    disallowedTagsMode: 'discard',
  });
}

/**
 * 清洗纯文本（去掉全部标签）。
 * @param text 原始文本
 */
export function stripTags(text: string | null | undefined): string {
  if (!text) return '';
  return sanitizeHtml(text, { allowedTags: [], allowedAttributes: {} });
}
