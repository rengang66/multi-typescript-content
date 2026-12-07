import { describe, expect, it, beforeEach } from 'vitest';
import { clearTokens, getAccessToken, getRefreshToken, setTokens } from '../src/utils/auth';

describe('令牌本地存储', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('写入后可读取双令牌', () => {
    setTokens('access-token', 'refresh-token');
    expect(getAccessToken()).toBe('access-token');
    expect(getRefreshToken()).toBe('refresh-token');
  });

  it('清理后返回空字符串', () => {
    setTokens('a', 'b');
    clearTokens();
    expect(getAccessToken()).toBe('');
    expect(getRefreshToken()).toBe('');
  });
});
