import { AcAutomaton } from './ac-automaton';

describe('AcAutomaton', () => {
  it('命中多个敏感词并返回起始下标', () => {
    const automaton = new AcAutomaton();
    automaton.build(['赌博', '诈骗', '违禁品']);
    const matches = automaton.match('拒绝赌博与诈骗行为');
    expect(matches.map((item) => item.word).sort()).toEqual(['诈骗', '赌博'].sort());
    expect(matches.find((item) => item.word === '赌博')?.index).toBe(2);
  });

  it('支持重叠词与重复词库去重', () => {
    const automaton = new AcAutomaton();
    automaton.build(['测试', '测试词', '测试']);
    expect(automaton.size).toBe(2);
    const matches = automaton.match('这是测试词');
    expect(matches.some((item) => item.word === '测试词')).toBe(true);
    expect(matches.some((item) => item.word === '测试')).toBe(true);
  });

  it('空词库或空文本返回空结果', () => {
    const automaton = new AcAutomaton();
    automaton.build([]);
    expect(automaton.match('任意文本')).toEqual([]);
    automaton.build(['敏感']);
    expect(automaton.match('')).toEqual([]);
  });
});
