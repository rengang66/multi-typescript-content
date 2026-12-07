/**
 * AC 自动机：多模式敏感词匹配，支持重叠命中与位置返回。
 */

/** 自动机节点 */
interface AcNode {
  next: Map<string, AcNode>;
  fail: AcNode | null;
  outputs: string[];
}

/** 命中结果 */
export interface AcMatch {
  word: string;
  index: number;
}

/** 创建空节点 */
function createNode(): AcNode {
  return { next: new Map(), fail: null, outputs: [] };
}

export class AcAutomaton {
  private root: AcNode = createNode();
  private wordCount = 0;

  /**
   * 重建词库（增删改后调用）。
   * @param words 敏感词列表
   */
  build(words: string[]): void {
    this.root = createNode();
    const unique = new Set(words.map((word) => word.trim()).filter(Boolean));
    unique.forEach((word) => {
      let node = this.root;
      for (const char of Array.from(word)) {
        let child = node.next.get(char);
        if (!child) {
          child = createNode();
          node.next.set(char, child);
        }
        node = child;
      }
      node.outputs.push(word);
    });
    this.wordCount = unique.size;
    this.buildFailLinks();
  }

  /** 构建失败指针（BFS） */
  private buildFailLinks(): void {
    const queue: AcNode[] = [];
    this.root.fail = null;
    this.root.next.forEach((child) => {
      child.fail = this.root;
      queue.push(child);
    });
    while (queue.length) {
      const current = queue.shift()!;
      current.next.forEach((child, char) => {
        let fail = current.fail;
        while (fail && !fail.next.has(char)) {
          fail = fail.fail;
        }
        child.fail = fail?.next.get(char) ?? this.root;
        if (child.fail === child) child.fail = this.root;
        child.outputs.push(...child.fail.outputs);
        queue.push(child);
      });
    }
  }

  /**
   * 扫描文本，返回全部命中词及起始下标（字符下标）。
   * @param text 待扫描文本
   */
  match(text: string): AcMatch[] {
    const matches: AcMatch[] = [];
    if (!text || this.wordCount === 0) return matches;
    const chars = Array.from(text);
    let node = this.root;
    chars.forEach((char, index) => {
      while (node && !node.next.has(char)) {
        node = node.fail as AcNode;
      }
      node = node?.next.get(char) ?? this.root;
      node.outputs.forEach((word) => {
        matches.push({ word, index: index - Array.from(word).length + 1 });
      });
    });
    return matches;
  }

  /** 当前词库数量 */
  get size(): number {
    return this.wordCount;
  }
}
