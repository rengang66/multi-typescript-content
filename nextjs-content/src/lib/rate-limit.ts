/** 滑动窗口限流器（内存实现，单机足够） */
export class SlidingWindowLimiter {
  private readonly hits = new Map<string, number[]>()

  constructor(
    private readonly limit: number,
    private readonly windowMs: number
  ) {}

  /** 判断某 key 在本窗口内是否还有额度；有则消费一次 */
  allow(key: string): boolean {
    const now = Date.now()
    const list = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs)
    if (list.length >= this.limit) {
      this.hits.set(key, list)
      return false
    }
    list.push(now)
    this.hits.set(key, list)
    return true
  }

  /** 剩余可用次数 */
  remaining(key: string): number {
    const now = Date.now()
    const list = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs)
    return Math.max(0, this.limit - list.length)
  }

  /** 清空（测试或解封场景） */
  reset(key?: string): void {
    if (key) this.hits.delete(key)
    else this.hits.clear()
  }
}

/** 登录失败锁定：连续失败 5 次锁定 15 分钟 */
export class LoginFailureGuard {
  private readonly failures = new Map<string, { count: number; lockedUntil: number }>()

  constructor(
    private readonly maxFailures = 5,
    private readonly lockMs = 15 * 60 * 1000
  ) {}

  /** 账户/IP 是否处于锁定状态 */
  isLocked(key: string): boolean {
    const entry = this.failures.get(key)
    if (!entry) return false
    if (entry.lockedUntil > Date.now()) return true
    if (entry.lockedUntil > 0 && entry.lockedUntil <= Date.now()) this.failures.delete(key)
    return false
  }

  /** 记录一次失败，达到阈值即锁定 */
  recordFailure(key: string): void {
    const entry = this.failures.get(key) ?? { count: 0, lockedUntil: 0 }
    entry.count += 1
    if (entry.count >= this.maxFailures) {
      entry.lockedUntil = Date.now() + this.lockMs
      entry.count = 0
    }
    this.failures.set(key, entry)
  }

  /** 登录成功后清除失败记录 */
  clear(key: string): void {
    this.failures.delete(key)
  }
}

/** 登录频率限制：5 次/分钟/IP */
export const loginRateLimiter = new SlidingWindowLimiter(5, 60 * 1000)

/** 登录失败锁定守卫 */
export const loginFailureGuard = new LoginFailureGuard()

/** 开放 API 限流器集合（按 appKey + 每分钟额度） */
const apiLimiters = new Map<string, SlidingWindowLimiter>()

/**
 * 开放 API 令牌桶：按 appKey 每分钟 rateLimit 次
 * @param appKey 应用 key
 * @param limit 每分钟上限
 */
export function allowApiRequest(appKey: string, limit: number): boolean {
  let limiter = apiLimiters.get(appKey)
  if (!limiter) {
    limiter = new SlidingWindowLimiter(Math.max(1, limit), 60 * 1000)
    apiLimiters.set(appKey, limiter)
  }
  return limiter.allow(appKey)
}

/** 前台评论提交限流：10 次/分钟/IP */
export const commentRateLimiter = new SlidingWindowLimiter(10, 60 * 1000)
