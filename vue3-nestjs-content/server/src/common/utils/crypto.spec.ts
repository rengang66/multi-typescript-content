import { decryptText, deriveAesKey, encryptText, hmacSha256, safeEqual } from './crypto';

describe('加密与签名工具', () => {
  const key = deriveAesKey('test-key');

  it('AES 加解密可还原明文且密文不重复', () => {
    const plain = '数据库密码-P@ssw0rd';
    const first = encryptText(plain, key);
    const second = encryptText(plain, key);
    expect(first).not.toBe(second);
    expect(decryptText(first, key)).toBe(plain);
  });

  it('错误密文解密返回空串', () => {
    expect(decryptText('bad-payload', key)).toBe('');
  });

  it('HMAC 签名稳定且恒定时间比较正确', () => {
    const sign = hmacSha256('app-key\n1700000000', 'secret');
    expect(sign).toBe(hmacSha256('app-key\n1700000000', 'secret'));
    expect(safeEqual(sign, sign)).toBe(true);
    expect(safeEqual(sign, hmacSha256('other', 'secret'))).toBe(false);
  });
});
