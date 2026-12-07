import { describe, expect, it } from 'vitest'
import {
  buildSignPayload,
  decryptSecret,
  encryptSecret,
  hmacSha256,
  verifySignature
} from '@/lib/sign'

const KEY = 'f3c1a9e7b5d2486f0a1c3e5d7b9f2a4c6e8d0b2f4a6c8e0d2b4f6a8c0e2d4b6f'
const SECRET = 'test-secret-value'

describe('开放 API 签名', () => {
  it('签名原串格式固定', () => {
    expect(buildSignPayload('get', '/api/v1/contents?page=1', '1700000000000', '')).toBe(
      'GET\n/api/v1/contents?page=1\n1700000000000\n'
    )
  })

  it('正确签名通过校验', () => {
    const now = 1_700_000_000_000
    const timestamp = String(now)
    const body = '{"contentId":"c1"}'
    const sign = hmacSha256(SECRET, buildSignPayload('POST', '/api/v1/metrics/report', timestamp, body))
    expect(
      verifySignature({
        secret: SECRET,
        method: 'POST',
        path: '/api/v1/metrics/report',
        timestamp,
        body,
        sign,
        now
      })
    ).toBe(true)
  })

  it('签名错误或时间戳超窗被拒绝', () => {
    const timestamp = '1700000000000'
    expect(
      verifySignature({
        secret: SECRET,
        method: 'GET',
        path: '/api/v1/contents',
        timestamp,
        body: '',
        sign: 'bad-sign',
        now: 1_700_000_000_000
      })
    ).toBe(false)

    const sign = hmacSha256(SECRET, buildSignPayload('GET', '/api/v1/contents', timestamp, ''))
    expect(
      verifySignature({
        secret: SECRET,
        method: 'GET',
        path: '/api/v1/contents',
        timestamp,
        body: '',
        sign,
        now: 1_700_000_000_000 + 6 * 60 * 1000
      })
    ).toBe(false)
  })

  it('secret 加密后可解密还原', () => {
    const cipher = encryptSecret(SECRET, KEY)
    expect(cipher).not.toContain(SECRET)
    expect(decryptSecret(cipher, KEY)).toBe(SECRET)
  })

  it('篡改密文解密失败', () => {
    const cipher = encryptSecret(SECRET, KEY)
    const tampered = `${cipher.slice(0, -2)}00`
    expect(() => decryptSecret(tampered, KEY)).toThrow()
  })
})
