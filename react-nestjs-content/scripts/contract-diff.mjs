import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const contractsDir = path.join(root, 'packages', 'contracts', 'openapi');

/**
 * 从 git HEAD 读取契约文件内容；不存在时返回 null。
 * @param {string} relativePath 仓库内相对路径
 * @returns {string | null} 内容
 */
function readHeadFile(relativePath) {
  try {
    return execFileSync('git', ['show', `HEAD:${relativePath}`], { cwd: root, encoding: 'utf8' });
  } catch {
    return null;
  }
}

/**
 * 提取契约中的「路径 + 方法」集合，用于检测破坏性变更。
 * @param {string} content yaml 文本
 * @returns {Set<string>} 形如 "POST /contents" 的集合
 */
function collectOperations(content) {
  const operations = new Set();
  let currentPath = null;
  for (const raw of content.split(/\r?\n/)) {
    const line = raw.replace(/\t/g, '  ');
    const pathMatch = /^ {2}(\/[^:]+):\s*$/.exec(line);
    if (pathMatch) {
      currentPath = pathMatch[1];
      continue;
    }
    const methodMatch = /^ {4}(get|post|put|patch|delete):\s*$/.exec(line);
    if (methodMatch && currentPath) {
      operations.add(`${methodMatch[1].toUpperCase()} ${currentPath}`);
      continue;
    }
    if (/^ {2}[a-zA-Z]/.test(line)) currentPath = null;
  }
  return operations;
}

if (!fs.existsSync(contractsDir)) {
  console.log('[skip] 契约目录不存在');
  process.exit(0);
}

let breaking = 0;
for (const file of fs.readdirSync(contractsDir).filter((name) => name.endsWith('.yaml'))) {
  const relative = path.posix.join('packages/contracts/openapi', file);
  const head = readHeadFile(relative);
  if (head === null) continue;
  const headOps = collectOperations(head);
  const currentOps = collectOperations(fs.readFileSync(path.join(contractsDir, file), 'utf8'));
  for (const op of headOps) {
    if (!currentOps.has(op)) {
      console.error(`[breaking] ${file} 删除了接口 ${op}`);
      breaking += 1;
    }
  }
}

if (breaking > 0) {
  console.error(`检测到 ${breaking} 处破坏性契约变更，已阻断。如确需变更请升级 API 版本。`);
  process.exit(1);
}
console.log('[ok] 未检测到破坏性契约变更（路径/方法级别）');
