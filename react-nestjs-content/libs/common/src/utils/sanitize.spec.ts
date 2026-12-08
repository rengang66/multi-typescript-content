import { extractMediaIds, sanitizeRichText, stripHtml } from './sanitize';

describe('sanitize', () => {
  it('应移除 script 等危险标签', () => {
    const result = sanitizeRichText('<p>hi</p><script>alert(1)</script>');
    expect(result).toBe('<p>hi</p>');
  });

  it('应保留 data-media-id 属性', () => {
    const result = sanitizeRichText('<img src="/files/a.png" data-media-id="m1" />');
    expect(result).toContain('data-media-id="m1"');
  });

  it('应提取媒体引用 id 并去重', () => {
    const html = '<img data-media-id="a"><img data-media-id="a"><img data-media-id="b">';
    expect(extractMediaIds(html)).toEqual(['a', 'b']);
  });

  it('stripHtml 应去掉标签', () => {
    expect(stripHtml('<p>标题<strong>加粗</strong></p>')).toBe('标题加粗');
  });
});
