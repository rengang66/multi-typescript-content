/** 单字段差异 */
export interface FieldDiff {
  field: string;
  from: unknown;
  to: unknown;
  kind: 'added' | 'removed' | 'changed';
}

/**
 * 计算两个对象的字段级差异（用于版本对比）。
 * @param before 旧快照
 * @param after 新快照
 * @param fields 参与比较的字段；不传则取两者并集
 */
export function diffObjects(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  fields?: string[],
): FieldDiff[] {
  const keys = fields ?? Array.from(new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})]));
  const diffs: FieldDiff[] = [];
  for (const key of keys) {
    if (key === 'updatedAt' || key === 'createdAt') continue;
    const from = before?.[key];
    const to = after?.[key];
    if (JSON.stringify(from) === JSON.stringify(to)) continue;
    if (from === undefined) {
      diffs.push({ field: key, from: null, to, kind: 'added' });
    } else if (to === undefined) {
      diffs.push({ field: key, from, to: null, kind: 'removed' });
    } else {
      diffs.push({ field: key, from, to, kind: 'changed' });
    }
  }
  return diffs;
}
