import { pickDataScope } from './data-scope';
import { DATA_SCOPE } from '../constants/status';

describe('数据范围合并', () => {
  it('取多个角色中的最大范围', () => {
    expect(pickDataScope([DATA_SCOPE.SELF, DATA_SCOPE.SITE])).toBe(DATA_SCOPE.SITE);
    expect(pickDataScope([DATA_SCOPE.CATEGORY, DATA_SCOPE.ALL])).toBe(DATA_SCOPE.ALL);
  });

  it('空角色默认 SELF', () => {
    expect(pickDataScope([])).toBe(DATA_SCOPE.SELF);
  });
});
