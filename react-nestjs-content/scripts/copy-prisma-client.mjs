import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.join(root, 'packages', 'prisma', 'generated');
const target = path.join(root, 'apps', 'cms-server', 'dist', 'packages', 'prisma', 'generated');

/**
 * 递归复制目录（逐文件复制，规避 Windows 下 fs.cpSync 的稳定性问题）。
 * @param {string} from 源目录
 * @param {string} to 目标目录
 */
function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const srcPath = path.join(from, entry.name);
    const destPath = path.join(to, entry.name);
    if (entry.isDirectory()) copyDir(srcPath, destPath);
    else if (entry.isFile()) fs.copyFileSync(srcPath, destPath);
  }
}

if (!fs.existsSync(source)) {
  console.warn('[warn] 未找到 Prisma 生成产物，请先执行 npm run prisma:generate');
  process.exit(0);
}

copyDir(source, target);
console.log(`[ok] 已复制 Prisma Client 到 ${target}`);
