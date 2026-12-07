import sanitizeHtml from 'sanitize-html'

/**
 * 展示端 HTML 清洗：白名单标签/属性，禁止 script/on* 事件
 * 保留 data-media-id 以支持媒体引用追踪
 */
export function sanitizeContentHtml(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: [
      'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'blockquote', 'pre', 'code',
      'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'hr',
      'a', 'img', 'figure', 'figcaption', 'table', 'thead', 'tbody', 'tr', 'th', 'td',
      'video', 'source', 'span', 'div'
    ],
    allowedAttributes: {
      a: ['href', 'title', 'target', 'rel'],
      img: ['src', 'alt', 'title', 'width', 'height', 'data-media-id'],
      video: ['src', 'controls', 'poster', 'width', 'height', 'data-media-id'],
      source: ['src', 'type'],
      '*': ['class', 'style']
    },
    allowedSchemes: ['http', 'https', 'mailto', 'data'],
    allowedSchemesByTag: { img: ['http', 'https', 'data'] },
    transformTags: {
      a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer' })
    }
  })
}

/** 从正文中提取被引用的媒体 ID（data-media-id="xxx"） */
export function extractMediaIds(body: string): string[] {
  const ids = new Set<string>()
  const regex = /data-media-id="([^"]+)"/g
  let match: RegExpExecArray | null
  while ((match = regex.exec(body)) !== null) {
    if (match[1]) ids.add(match[1])
  }
  return [...ids]
}

/** 去除 HTML 标签，得到纯文本（用于摘要/敏感词扫描） */
export function stripHtml(html: string): string {
  return sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} }).replace(/\s+/g, ' ').trim()
}
