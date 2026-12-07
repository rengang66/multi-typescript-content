import { buildTree, collectDescendantIds, wouldCreateCycle } from './tree';

describe('树工具', () => {
  const nodes = [
    { id: '1', parentId: null },
    { id: '2', parentId: '1' },
    { id: '3', parentId: '2' },
    { id: '4', parentId: null },
  ];

  it('按 parentId 建树', () => {
    const tree = buildTree(nodes);
    expect(tree.map((node) => node.id)).toEqual(['1', '4']);
    expect(tree[0].children[0].children[0].id).toBe('3');
  });

  it('收集子孙节点', () => {
    expect(collectDescendantIds(nodes, ['2']).sort()).toEqual(['2', '3']);
  });

  it('阻止移动到自身或子孙节点', () => {
    expect(wouldCreateCycle(nodes, '1', '3')).toBe(true);
    expect(wouldCreateCycle(nodes, '1', '1')).toBe(true);
    expect(wouldCreateCycle(nodes, '3', '4')).toBe(false);
  });
});
