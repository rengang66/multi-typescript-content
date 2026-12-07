import { describe, expect, it } from 'vitest'
import { diffLines } from '@/lib/diff'
import { extractMediaIds } from '@/lib/sanitize'

describe('版本 diff 与媒体引用', () => {
  it('按行对比标记新增/删除/相同', () => {
    const result = diffLines('a\nb\nc', 'a\nx\nc')
    expect(result.filter((r) => r.type === 'same').map((r) => r.text)).toEqual(['a', 'c'])
    expect(result.some((r) => r.type === 'add' && r.text === 'x')).toBe(true)
    expect(result.some((r) => r.type === 'remove' && r.text === 'b')).toBe(true)
  })

  it('完全相同内容全部为 same', () => {
    const result = diffLines('a\nb', 'a\nb')
    expect(result.every((r) => r.type === 'same')).toBe(true)
  })

  it('提取正文中的 data-media-id 并去重', () => {
    const html = '<p><img data-media-id="m1" src="/a.png"><img data-media-id="m2"><img data-media-id="m1"></p>'
    expect(extractMediaIds(html)).toEqual(['m1', 'm2'])
    expect(extractMediaIds('<p>无图</p>')).toEqual([])
  })
})
