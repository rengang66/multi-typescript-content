import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const modules = ['auth', 'content', 'publish', 'media', 'interaction', 'analytics', 'config'];

/**
 * 读取仓库根 .env（不覆盖已存在的进程环境变量），保证 Prisma CLI 能拿到各库 URL。
 * @returns {Record<string, string>} 合并后的环境变量
 */
function loadEnv() {
  const env = { ...process.env };
  const envPath = path.join(root, '.env');
  if (!fs.existsSync(envPath)) return env;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const index = trimmed.indexOf('=');
    if (index < 0) continue;
    const key = trimmed.slice(0, index).trim();
    const value = trimmed.slice(index + 1).trim();
    if (!(key in env)) env[key] = value;
  }
  return env;
}

const env = loadEnv();
const prismaCli = path.join(root, 'node_modules', 'prisma', 'build', 'index.js');
let failed = 0;

for (const moduleName of modules) {
  const schema = path.join(root, 'packages', 'prisma', moduleName, 'schema.prisma');
  if (!fs.existsSync(schema)) {
    console.warn(`[skip] 缺少 ${schema}`);
    continue;
  }
  try {
    execFileSync(process.execPath, [prismaCli, 'generate', `--schema=${schema}`], {
      cwd: root,
      env,
      stdio: 'inherit',
    });
    console.log(`[ok] prisma generate ${moduleName}`);
  } catch (error) {
    failed += 1;
    console.warn(`[warn] prisma generate ${moduleName} 失败：${error.message}`);
  }
}

if (failed > 0) {
  console.warn(`[warn] ${failed} 个模块生成失败，请先执行 npm install 后重试 npm run prisma:generate`);
}
