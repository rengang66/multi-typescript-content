import { validateExtFields, ValidatorField } from './validator';

/** 构造字段定义 */
function field(partial: Partial<ValidatorField>): ValidatorField {
  return {
    fieldKey: 'title',
    label: '标题',
    type: 'text',
    required: false,
    rules: null,
    options: null,
    ...partial,
  };
}

describe('动态字段校验', () => {
  it('必填字符串为空时报错', () => {
    const result = validateExtFields([field({ required: true })], { title: '  ' });
    expect(result.success).toBe(false);
    expect(result.errors[0].message).toContain('必填');
  });

  it('数字与长度规则生效', () => {
    const fields = [
      field({ fieldKey: 'count', label: '数量', type: 'number', rules: JSON.stringify({ min: 1, max: 10 }) }),
      field({ fieldKey: 'code', label: '编码', rules: JSON.stringify({ minLength: 3 }) }),
    ];
    expect(validateExtFields(fields, { count: 5, code: 'abc' }).success).toBe(true);
    expect(validateExtFields(fields, { count: 99, code: 'a' }).success).toBe(false);
  });

  it('select 值必须在选项内', () => {
    const select = field({
      fieldKey: 'level',
      label: '等级',
      type: 'select',
      options: JSON.stringify(['A', 'B']),
    });
    expect(validateExtFields([select], { level: 'A' }).success).toBe(true);
    expect(validateExtFields([select], { level: 'C' }).success).toBe(false);
  });
});
