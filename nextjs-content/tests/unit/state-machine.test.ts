import { describe, expect, it } from 'vitest'
import { canTransition, CONTENT_STATUS_TRANSITIONS } from '@/lib/validators/enums'

describe('内容状态机', () => {
  it('允许 DRAFT/REJECTED 提交审核', () => {
    expect(canTransition('DRAFT', 'PENDING')).toBe(true)
    expect(canTransition('REJECTED', 'PENDING')).toBe(true)
  })

  it('允许审核通过/驳回', () => {
    expect(canTransition('PENDING', 'APPROVED')).toBe(true)
    expect(canTransition('PENDING', 'REJECTED')).toBe(true)
  })

  it('禁止跨状态跳转', () => {
    expect(canTransition('DRAFT', 'PUBLISHED')).toBe(false)
    expect(canTransition('PENDING', 'PUBLISHED')).toBe(false)
    expect(canTransition('ARCHIVED', 'PUBLISHED')).toBe(false)
    expect(canTransition('PUBLISHED', 'PENDING')).toBe(false)
  })

  it('允许发布与下线', () => {
    expect(canTransition('APPROVED', 'PUBLISHED')).toBe(true)
    expect(canTransition('PUBLISHED', 'OFFLINE')).toBe(true)
    expect(canTransition('OFFLINE', 'APPROVED')).toBe(true)
  })

  it('未知状态一律拒绝', () => {
    expect(canTransition('UNKNOWN', 'DRAFT')).toBe(false)
    expect(Object.keys(CONTENT_STATUS_TRANSITIONS)).toHaveLength(7)
  })
})
