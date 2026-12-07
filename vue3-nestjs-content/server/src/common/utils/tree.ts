/**
 * 树结构工具：栏目/分类/菜单统一使用 id + parentId 建树。
 */

/** 具备父子关系的节点约束 */
export interface TreeLike {
  id: string;
  parentId?: string | null;
}

/** 递归树节点类型（children 为同构节点） */
export type TreeNode<T extends TreeLike> = T & { children: TreeNode<T>[] };

/**
 * 内存建树（一次遍历，避免 N+1 查询）。
 * @param items 扁平节点列表
 * @param rootParentId 根节点的 parentId 判定值
 */
export function buildTree<T extends TreeLike>(items: T[], rootParentId: string | null = null): Array<TreeNode<T>> {
  const map = new Map<string, TreeNode<T>>();
  items.forEach((item) => map.set(item.id, { ...item, children: [] } as TreeNode<T>));
  const roots: Array<TreeNode<T>> = [];
  items.forEach((item) => {
    const node = map.get(item.id)!;
    const parentId = item.parentId ?? null;
    if (parentId && map.has(parentId)) {
      map.get(parentId)!.children.push(node);
    } else if (parentId === rootParentId || parentId === null) {
      roots.push(node);
    }
  });
  return roots;
}

/**
 * 收集指定节点的全部子孙 id（含自身）。
 * @param items 扁平节点列表
 * @param rootIds 起始节点 id
 */
export function collectDescendantIds<T extends TreeLike>(items: T[], rootIds: string[]): string[] {
  const childrenMap = new Map<string, string[]>();
  items.forEach((item) => {
    const parentId = item.parentId ?? null;
    if (parentId) {
      const list = childrenMap.get(parentId) ?? [];
      list.push(item.id);
      childrenMap.set(parentId, list);
    }
  });
  const result = new Set<string>();
  const queue = [...rootIds];
  while (queue.length) {
    const current = queue.shift()!;
    if (result.has(current)) continue;
    result.add(current);
    (childrenMap.get(current) ?? []).forEach((child) => queue.push(child));
  }
  return [...result];
}

/**
 * 判断把 nodeId 挂到 targetParentId 下是否会形成环。
 * @param items 扁平节点列表
 * @param nodeId 被移动节点
 * @param targetParentId 目标父节点
 */
export function wouldCreateCycle<T extends TreeLike>(items: T[], nodeId: string, targetParentId: string | null): boolean {
  if (!targetParentId) return false;
  if (targetParentId === nodeId) return true;
  const descendants = new Set(collectDescendantIds(items, [nodeId]));
  return descendants.has(targetParentId);
}
