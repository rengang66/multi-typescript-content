import { describe, expect, it } from 'vitest'
import { LoginFailureGuard, SlidingWindowLimiter } from '@/lib/rate-limit'

describe('限流与登录锁定', () => {
  it('滑动窗口在额度内放行，超出拒绝', () => {
    const limiter = new SlidingWindowLimiter(3, 60_000)
    expect(limiter.allow('ip')).toBe(true)
    expect(limiter.allow('ip')).toBe(true)
    expect(limiter.allow('ip')).toBe(true)
    expect(limiter.allow('ip')).toBe(false)
    expect(limiter.remaining('ip')).toBe(0)
    limiter.reset('ip')
    expect(limiter.allow('ip')).toBe(true)
  })

  it('连续失败 5 次后锁定', () => {
    const guard = new LoginFailureGuard(5, 1000)
    for (let i = 0; i < 4; i += 1) guard.recordFailure('user')
    expect(guard.isLocked('user')).toBe(false)
    guard.recordFailure('user')
    expect(guard.isLocked('user')).toBe(true)
    guard.clear('user')
    expect(guard.isLocked('user')).toBe(false)
  })
})
