import { decryptText, deriveAesKey, encryptText, sha256 } from './crypto';

describe('crypto', () => {
  const key = deriveAesKey('0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef');

  it('AES-256-GCM 加密后可解密还原', () => {
    const cipher = encryptText('client-secret', key);
    expect(cipher).not.toContain('client-secret');
    expect(decryptText(cipher, key)).toBe('client-secret');
  });

  it('密文被篡改时解密返回空串', () => {
    const cipher = encryptText('value', key);
    expect(decryptText(`${cipher}ff`, key)).toBe('');
  });

  it('sha256 输出稳定', () => {
    expect(sha256('abc')).toBe(sha256('abc'));
    expect(sha256('abc')).toHaveLength(64);
  });

  it('非 64 位 hex 的密钥会派生为 32 字节', () => {
    expect(deriveAesKey('short-key')).toHaveLength(32);
  });
});
