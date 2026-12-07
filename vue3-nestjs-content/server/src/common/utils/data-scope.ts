import { DataScope, DATA_SCOPE } from '../constants/status';

const PRIORITY: Record<string, number> = {
  [DATA_SCOPE.ALL]: 4,
  [DATA_SCOPE.SITE]: 3,
  [DATA_SCOPE.CATEGORY]: 2,
  [DATA_SCOPE.SELF]: 1,
};

/**
 * 从多个角色的数据范围中取最大范围。
 * @param scopes 角色数据范围列表
 */
export function pickDataScope(scopes: string[]): DataScope {
  let picked: DataScope = DATA_SCOPE.SELF;
  let max = 0;
  scopes.forEach((scope) => {
    const priority = PRIORITY[scope] ?? 0;
    if (priority > max) {
      max = priority;
      picked = scope as DataScope;
    }
  });
  return picked;
}
