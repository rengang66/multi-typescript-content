import { buildDataScopeWhere } from './data-scope';

describe('buildDataScopeWhere', () => {
  it('ALL 不附加条件', () => {
    expect(buildDataScopeWhere('ALL', [], 'u1')).toEqual({});
  });

  it('SITE 生成站点 in 条件，空数组时永不命中', () => {
    expect(buildDataScopeWhere('SITE', ['s1', 's2'], 'u1')).toEqual({ siteId: { in: ['s1', 's2'] } });
    expect(buildDataScopeWhere('SITE', [], 'u1')).toEqual({ siteId: { in: ['__cms_never_match__'] } });
  });

  it('CATEGORY 生成栏目 in 条件', () => {
    expect(buildDataScopeWhere('CATEGORY', ['c1'], 'u1')).toEqual({ categoryId: { in: ['c1'] } });
  });

  it('SELF 只按 creatorId 过滤', () => {
    expect(buildDataScopeWhere('SELF', [], 'u9')).toEqual({ creatorId: 'u9' });
  });

  it('支持自定义字段名', () => {
    expect(buildDataScopeWhere('SELF', [], 'u9', { creatorId: 'authorId' })).toEqual({ authorId: 'u9' });
  });
});
