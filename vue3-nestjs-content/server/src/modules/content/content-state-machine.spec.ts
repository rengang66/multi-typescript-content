import { canTransit, assertTransit } from './content-state-machine';
import { CONTENT_STATUS } from '../../common/constants/status';

describe('ContentStateMachine', () => {
  it('允许草稿提交审核与归档', () => {
    expect(canTransit(CONTENT_STATUS.DRAFT, CONTENT_STATUS.PENDING)).toBe(true);
    expect(canTransit(CONTENT_STATUS.DRAFT, CONTENT_STATUS.ARCHIVED)).toBe(true);
  });

  it('禁止草稿直接发布', () => {
    expect(canTransit(CONTENT_STATUS.DRAFT, CONTENT_STATUS.PUBLISHED)).toBe(false);
  });

  it('审核中只能通过或驳回', () => {
    expect(canTransit(CONTENT_STATUS.AUDITING, CONTENT_STATUS.APPROVED)).toBe(true);
    expect(canTransit(CONTENT_STATUS.AUDITING, CONTENT_STATUS.REJECTED)).toBe(true);
    expect(canTransit(CONTENT_STATUS.AUDITING, CONTENT_STATUS.DRAFT)).toBe(false);
  });

  it('已发布可下线或归档', () => {
    expect(canTransit(CONTENT_STATUS.PUBLISHED, CONTENT_STATUS.OFFLINE)).toBe(true);
    expect(canTransit(CONTENT_STATUS.PUBLISHED, CONTENT_STATUS.ARCHIVED)).toBe(true);
  });

  it('非法迁移抛出 400', () => {
    expect(() => assertTransit(CONTENT_STATUS.PUBLISHED, CONTENT_STATUS.AUDITING)).toThrow('不允许');
  });
});
