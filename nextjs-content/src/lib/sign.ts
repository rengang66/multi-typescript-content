import crypto from 'node:crypto'
import { ValidationError } from './errors'

/** 默认签名时间窗：5 分钟 */
export const SIGN_TOLERANCE_MS = 5 * 60 * 1000

/** HMAC-SHA256 十六进制签名 */
export function hmacSha256(secret: string, payload: string): string {
  return crypto.createHmac('sha256', secret).update(payload).digest('hex')
}

/** 拼装待签名原文：method + path + timestamp + body */
export function buildSignPayload(method: string, path: string, timestamp: string, body: string): string {
  return `${method.toUpperCase()}\n${path}\n${timestamp}\n${body}`
}

export interface VerifySignatureInput {
  secret: string
  method: string
  path: string
  timestamp: string
  body: string
  sign: string
  /** 当前时间，便于测试注入 */
  now?: number
  toleranceMs?: number
}

/**
 * 校验开放 API 签名（含时间戳防重放窗口）
 * 返回 false 时不区分原因，由调用方统一返回 401
 */
export function verifySignature(input: VerifySignatureInput): boolean {
  const { secret, method, path, timestamp, body, sign } = input
  if (!secret || !timestamp || !sign) return false
  const ts = Number(timestamp)
  if (!Number.isFinite(ts)) return false
  const now = input.now ?? Date.now()
  const tolerance = input.toleranceMs ?? SIGN_TOLERANCE_MS
  if (Math.abs(now - ts) > tolerance) return false

  const expected = hmacSha256(secret, buildSignPayload(method, path, timestamp, body))
  const a = Buffer.from(expected)
  const b = Buffer.from(sign.toLowerCase())
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

/** 读取 AES-256-GCM 密钥（32 字节 hex） */
function getAesKey(keyHex?: string): Buffer {
  const raw = keyHex ?? process.env.API_SECRET_KEY ?? ''
  if (!/^[0-9a-fA-F]{64}$/.test(raw)) {
    throw new ValidationError('API_SECRET_KEY 必须是 32 字节 hex 字符串')
  }
  return Buffer.from(raw, 'hex')
}

/** 加密 API secret（存储到 ApiKey.secretHash，格式 iv:tag:cipher） */
export function encryptSecret(plain: string, keyHex?: string): string {
  const key = getAesKey(keyHex)
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv)
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`
}

/** 解密 API secret（验签需要原文） */
export function decryptSecret(payload: string, keyHex?: string): string {
  const key = getAesKey(keyHex)
  const [ivHex, tagHex, dataHex] = payload.split(':')
  if (!ivHex || !tagHex || !dataHex) throw new ValidationError('密钥密文格式不正确')
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'))
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'))
  const decrypted = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()])
  return decrypted.toString('utf8')
}

/** 生成开放 API 应用凭证（appKey + secret 原文 + 加密后密文） */
export function generateAppCredentials(): { appKey: string; secret: string; secretCipher: string } {
  const appKey = `ak_${crypto.randomBytes(12).toString('hex')}`
  const secret = crypto.randomBytes(24).toString('hex')
  return { appKey, secret, secretCipher: encryptSecret(secret) }
}

/** 生成随机强密码（seed 用） */
export function randomPassword(length = 12): string {
  return crypto.randomBytes(length).toString('base64url').slice(0, length)
}
