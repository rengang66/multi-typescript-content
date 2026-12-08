import {
  CONTENT_STATUS,
  CONTENT_TRANSITIONS,
  assertTransit,
  type ContentStatus,
} from './content.constants';

describe('content 状态机', () => {
  it('合法边全部通过', () => {
    const legal: Array<[ContentStatus, ContentStatus]> = [
      ['DRAFT', 'PENDING_AUDIT'],
      ['PENDING_AUDIT', 'AUDITING'],
      ['PENDING_AUDIT', 'REJECTED'],
      ['PENDING_AUDIT', 'DRAFT'],
      ['AUDITING', 'APPROVED'],
      ['AUDITING', 'REJECTED'],
      ['REJECTED', 'DRAFT'],
      ['REJECTED', 'PENDING_AUDIT'],
      ['APPROVED', 'PUBLISHED'],
      ['APPROVED', 'OFFLINE'],
      ['PUBLISHED', 'OFFLINE'],
      ['OFFLINE', 'PUBLISHED'],
      ['OFFLINE', 'ARCHIVED'],
    ];
    for (const [from, to] of legal) {
      expect(() => assertTransit(from, to)).not.toThrow();
    }
  });

  it('非法边返回 INVALID_TRANSITION', () => {
    const illegal: Array<[ContentStatus, ContentStatus]> = [
      ['DRAFT', 'PUBLISHED'],
      ['ARCHIVED', 'PUBLISHED'],
      ['ARCHIVED', 'DRAFT'],
      ['PUBLISHED', 'DRAFT'],
      ['AUDITING', 'PUBLISHED'],
    ];
    for (const [from, to] of illegal) {
      try {
        assertTransit(from, to);
        throw new Error(`应拒绝 ${from} -> ${to}`);
      } catch (error) {
        expect((error as { code?: number }).code).toBe(20001);
      }
    }
  });

  it('状态表覆盖全部状态且终态为空', () => {
    expect(Object.keys(CONTENT_TRANSITIONS).sort()).toEqual(Object.values(CONTENT_STATUS).sort());
    expect(CONTENT_TRANSITIONS.ARCHIVED).toEqual([]);
  });
});
