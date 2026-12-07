import { describe, expect, it } from 'vitest'
import { AhoCorasick, scanSensitiveWords } from '@/lib/sensitive'

describe('敏感词匹配（Aho-Corasick）', () => {
  it('命中单个与多个关键词', () => {
    const words = ['赌博', '诈骗', '违禁']
    expect(scanSensitiveWords('这里有赌博内容', words)).toEqual(['赌博'])
    const hits = scanSensitiveWords('赌博与诈骗都不可取', words)
    expect(hits).toHaveLength(2)
    expect(hits.sort()).toEqual(['赌博', '诈骗'].sort())
  })

  it('大小写不敏感（英文）', () => {
    const ac = new AhoCorasick(['BAD', 'Spam'])
    expect(ac.match('this is bad and SPAM').sort()).toEqual(['BAD', 'Spam'])
  })

  it('无命中返回空数组', () => {
    expect(scanSensitiveWords('正常内容', ['赌博'])).toEqual([])
    expect(scanSensitiveWords('', ['赌博'])).toEqual([])
    expect(scanSensitiveWords('任意文本', [])).toEqual([])
  })

  it('后缀/前缀重叠词均可命中', () => {
    const ac = new AhoCorasick(['abc', 'bc', 'cde'])
    expect(ac.match('abcde').sort()).toEqual(['abc', 'bc', 'cde'])
  })
})
