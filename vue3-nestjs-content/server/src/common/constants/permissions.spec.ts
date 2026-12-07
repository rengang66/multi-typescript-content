import { filterMenusByPermissions } from './permissions';

describe('菜单权限过滤', () => {
  it('无权限时返回空菜单', () => {
    expect(filterMenusByPermissions(new Set())).toEqual([]);
  });

  it('仅保留有权限的菜单与父级分组', () => {
    const codes = new Set(['menu:content', 'menu:content:list', 'menu:content:edit']);
    const menus = filterMenusByPermissions(codes);
    expect(menus).toHaveLength(1);
    expect(menus[0].code).toBe('menu:content');
    expect(menus[0].children?.map((child) => child.code)).toEqual(['menu:content:list', 'menu:content:edit']);
  });

  it('父菜单无权限但有子菜单权限时保留父分组', () => {
    const menus = filterMenusByPermissions(new Set(['menu:audit:pending']));
    expect(menus[0].code).toBe('menu:audit');
    expect(menus[0].children?.[0].code).toBe('menu:audit:pending');
  });
});
