interface AcNode {
  children: Map<string, AcNode>
  fail?: AcNode
  outputs: string[]
}

/** Aho-Corasick 多模式匹配器，用于敏感词高效扫描 */
export class AhoCorasick {
  private readonly root: AcNode = { children: new Map(), outputs: [] }
  private built = false

  constructor(words: string[] = []) {
    words.filter(Boolean).forEach((word) => this.add(word))
    this.build()
  }

  /** 添加一个模式词 */
  add(word: string): void {
    const text = word.toLowerCase()
    let node = this.root
    for (const ch of text) {
      let next = node.children.get(ch)
      if (!next) {
        next = { children: new Map(), outputs: [] }
        node.children.set(ch, next)
      }
      node = next
    }
    node.outputs.push(word)
    this.built = false
  }

  /** 构建失败指针 */
  build(): void {
    const queue: AcNode[] = []
    this.root.fail = this.root
    for (const child of this.root.children.values()) {
      child.fail = this.root
      queue.push(child)
    }
    while (queue.length > 0) {
      const current = queue.shift() as AcNode
      for (const [ch, child] of current.children) {
        let fallback = current.fail as AcNode
        while (fallback !== this.root && !fallback.children.has(ch)) {
          fallback = fallback.fail as AcNode
        }
        child.fail = fallback.children.get(ch) ?? this.root
        child.outputs = [...child.outputs, ...(child.fail.outputs ?? [])]
        queue.push(child)
      }
    }
    this.built = true
  }

  /** 扫描文本，返回命中的模式词（去重） */
  match(text: string): string[] {
    if (!this.built) this.build()
    const hits = new Set<string>()
    let node = this.root
    for (const raw of text.toLowerCase()) {
      while (node !== this.root && !node.children.has(raw)) {
        node = node.fail as AcNode
      }
      node = node.children.get(raw) ?? this.root
      for (const output of node.outputs) hits.add(output)
    }
    return [...hits]
  }
}

/**
 * 扫描文本中的敏感词
 * @param text 待检测文本（标题 + 正文）
 * @param words 敏感词列表
 */
export function scanSensitiveWords(text: string, words: string[]): string[] {
  if (!text || words.length === 0) return []
  return new AhoCorasick(words).match(text)
}
