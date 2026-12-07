import type { NextRequest } from 'next/server'
import { prisma } from './db'
import { decryptSecret, verifySignature } from './sign'
import { allowApiRequest } from './rate-limit'
import { safeJsonParse } from './json'

export interface ApiKeyContext {
  id: string
  appKey: string
  name: string
  scopes: string[]
}

export type ApiAuthResult =
  | { ok: true; key: ApiKeyContext; body: string }
  | { ok: false; status: number; code: string; message: string }

/**
 * 开放 API 鉴权：X-App-Key + X-Timestamp + X-Sign
 * 校验顺序：appKey 存在 → 限流 → 时间窗 → HMAC 签名
 */
export async function authenticateApiRequest(req: NextRequest): Promise<ApiAuthResult> {
  const appKey = req.headers.get('x-app-key') ?? ''
  const timestamp = req.headers.get('x-timestamp') ?? ''
  const sign = req.headers.get('x-sign') ?? ''

  if (!appKey || !timestamp || !sign) {
    return { ok: false, status: 401, code: 'UNAUTHORIZED', message: '缺少鉴权头 X-App-Key/X-Timestamp/X-Sign' }
  }

  const record = await prisma.apiKey.findUnique({ where: { appKey } })
  if (!record || !record.enabled) {
    return { ok: false, status: 401, code: 'UNAUTHORIZED', message: '无效的 appKey' }
  }

  if (!allowApiRequest(appKey, record.rateLimit)) {
    return { ok: false, status: 429, code: 'RATE_LIMITED', message: '请求过于频繁，请稍后再试' }
  }

  const body = req.method === 'GET' || req.method === 'HEAD' ? '' : await req.text()
  let secret = ''
  try {
    secret = decryptSecret(record.secretHash)
  } catch {
    return { ok: false, status: 401, code: 'UNAUTHORIZED', message: '密钥不可用' }
  }

  const url = new URL(req.url)
  const path = `${url.pathname}${url.search}`
  const valid = verifySignature({
    secret,
    method: req.method,
    path,
    timestamp,
    body,
    sign
  })
  if (!valid) {
    return { ok: false, status: 401, code: 'UNAUTHORIZED', message: '签名校验失败或时间戳过期' }
  }

  return {
    ok: true,
    body,
    key: {
      id: record.id,
      appKey: record.appKey,
      name: record.name,
      scopes: safeJsonParse<string[]>(record.scopes, [])
    }
  }
}

/** 判断 API Key 是否具备指定 scope */
export function hasScope(key: ApiKeyContext, scope: string): boolean {
  return key.scopes.includes('*') || key.scopes.includes(scope)
}
