import { AcAutomaton } from './ac-automaton';

describe('AcAutomaton', () => {
  it('应命中全部敏感词并返回位置（含重叠）', () => {
    const automaton = new AcAutomaton();
    automaton.build(['敏感', '敏感词', '测试']);
    const matches = automaton.match('这是一个敏感词的测试文本');
    expect(matches.map((item) => item.word).sort()).toEqual(['敏感', '敏感词', '测试'].sort());
    expect(matches.find((item) => item.word === '敏感')?.index).toBe(4);
  });

  it('应忽略大小写并支持重复命中', () => {
    const automaton = new AcAutomaton();
    automaton.build(['Bad']);
    const matches = automaton.match('bad BAD');
    expect(matches).toHaveLength(2);
  });

  it('空文本或无词库时返回空数组', () => {
    const automaton = new AcAutomaton();
    expect(automaton.match('任意文本')).toEqual([]);
    automaton.build(['词']);
    expect(automaton.match('')).toEqual([]);
  });
});
