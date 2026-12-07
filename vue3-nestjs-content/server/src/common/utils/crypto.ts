import { createCipheriv, createDecipheriv, createHmac, randomBytes, scryptSync, timingSafeEqual } from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;

/**
 * 归一化 AES 密钥：接受 64 位 hex，其余情况用 scrypt 派生 32 字节。
 * @param raw 环境变量中的密钥原文
 */
export function deriveAesKey(raw?: string): Buffer {
  if (raw && /^[0-9a-fA-F]{64}$/.test(raw)) {
    return Buffer.from(raw, 'hex');
  }
  return scryptSync(raw || 'vue3-nestjs-content-default-key', 'cms-config-salt', 32);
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
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

/**
 * 解密 `iv:tag:cipher`，失败返回空串（避免异常泄露密钥信息）。
 * @param payload 密文
 * @param key 32 字节密钥
 */
export function decryptText(payload: string, key: Buffer): string {
  try {
    const [ivHex, tagHex, dataHex] = payload.split(':');
    if (!ivHex || !tagHex || !dataHex) return '';
    const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]);
    return decrypted.toString('utf8');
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
 * 恒定时间比较签名，避免时序攻击。
 * @param a 签名 A
 * @param b 签名 B
 */
export function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

/**
 * 生成随机十六进制字符串（用于 appSecret / refresh token 等）。
 * @param bytes 字节数
 */
export function randomToken(bytes = 24): string {
  return randomBytes(bytes).toString('hex');
}
