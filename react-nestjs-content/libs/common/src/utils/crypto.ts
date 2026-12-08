import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;

/**
 * 归一化 AES 密钥：接受 64 位 hex，否则用 scrypt 派生 32 字节。
 * @param raw 环境变量中的密钥原文
 */
export function deriveAesKey(raw?: string): Buffer {
  if (raw && /^[0-9a-fA-F]{64}$/.test(raw)) {
    return Buffer.from(raw, 'hex');
  }
  return scryptSync(raw || 'cms-default-key', 'cms-config-salt', 32);
}

/**
 * AES-256-GCM 加密，输出 `iv:tag:cipher` 的 hex 串。
 * @param plain 明文
 * @param key 32 字节密钥
 */
export function encryptText(plain: string, key: Buffer): string {
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return `${iv.toString('hex')}:${cipher.getAuthTag().toString('hex')}:${encrypted.toString('hex')}`;
}

/**
 * 解密 `iv:tag:cipher`，失败返回空串（避免泄露密钥信息）。
 * @param payload 密文
 * @param key 32 字节密钥
 */
export function decryptText(payload: string, key: Buffer): string {
  try {
    const [ivHex, tagHex, dataHex] = payload.split(':');
    if (!ivHex || !tagHex || !dataHex) return '';
    const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    return Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]).toString('utf8');
  } catch {
    return '';
  }
}

/**
 * 计算 HMAC-SHA256 十六进制签名。
 * @param data 待签名文本
 * @param secret 密钥
 */
export function hmacSha256(data: string, secret: string): string {
  return createHmac('sha256', secret).update(data, 'utf8').digest('hex');
}

/**
 * 计算 SHA-256 十六进制摘要（用于 Refresh Token 存储）。
 * @param data 原文
 */
export function sha256(data: string): string {
  return createHash('sha256').update(data, 'utf8').digest('hex');
}

/**
 * 恒定时间比较，避免时序攻击。
 * @param a 字符串 A
 * @param b 字符串 B
 */
export function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

/**
 * 生成随机十六进制串（Refresh Token、uploadId 等）。
 * @param bytes 字节数
 */
export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString('hex');
}
