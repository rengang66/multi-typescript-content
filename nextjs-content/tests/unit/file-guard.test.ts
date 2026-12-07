import { describe, expect, it } from 'vitest'
import { detectMime, verifyUpload } from '@/lib/file-guard'

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])
const PDF = Buffer.from('%PDF-1.7\\n', 'ascii')
const FAKE = Buffer.from('plain text content', 'ascii')
const limits = { image: 10, video: 200, doc: 50 }

describe('上传文件校验', () => {
  it('按 magic number 识别真实类型', () => {
    expect(detectMime(PNG)).toBe('image/png')
    expect(detectMime(JPEG)).toBe('image/jpeg')
    expect(detectMime(PDF)).toBe('application/pdf')
    expect(detectMime(FAKE)).toBeNull()
  })

  it('拒绝伪造成图片的文本文件', () => {
    expect(() => verifyUpload(FAKE, 'evil.png', limits)).toThrow('不支持的文件类型')
  })

  it('拒绝扩展名与真实类型不一致', () => {
    expect(() => verifyUpload(PNG, 'evil.jpg', limits)).toThrow('扩展名')
  })

  it('接受合法图片并返回标准扩展名', () => {
    expect(verifyUpload(PNG, 'ok.png', limits)).toEqual({ mime: 'image/png', ext: 'png', kind: 'image' })
  })

  it('超过大小上限被拒绝', () => {
    const big = Buffer.concat([PNG, Buffer.alloc(11 * 1024 * 1024)])
    expect(() => verifyUpload(big, 'big.png', limits)).toThrow('上限')
  })
})
