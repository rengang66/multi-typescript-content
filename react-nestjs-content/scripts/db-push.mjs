import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const modules = ['auth', 'content', 'publish', 'media', 'interaction', 'analytics', 'config'];

/**
 * 读取 .env 并与当前进程环境合并。
 * @returns {Record<string, string>} 环境变量
 */
export function loadEnv() {
  const env = { ...process.env };
  const envPath = path.join(root, '.env');
  if (!fs.existsSync(envPath)) return env;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const index = trimmed.indexOf('=');
    if (index < 0) continue;
    const key = trimmed.slice(0, index).trim();
    if (!(key in env)) env[key] = trimmed.slice(index + 1).trim();
  }
  return absolutizeDbUrls(env);
}

/**
 * 把 DB URL 中的相对路径按仓库根展开（Prisma CLI 以 schema 目录为基准，必须传绝对路径）。
 * @param {Record<string, string>} env 环境变量
 * @returns {Record<string, string>} 处理后的环境变量
 */
function absolutizeDbUrls(env) {
  for (const moduleName of modules) {
    const key = `${moduleName.toUpperCase()}_DB_URL`;
    const value = env[key];
    if (!value || !value.startsWith('file:')) continue;
    const filePath = value.slice('file:'.length);
    if (path.isAbsolute(filePath)) continue;
    const absolute = path.resolve(root, filePath);
    fs.mkdirSync(path.dirname(absolute), { recursive: true });
    env[key] = `file:${absolute}`;
  }
  return env;
}

/**
 * 执行 Prisma CLI（直接用 node 运行本地 CLI，规避 Windows 下 npx.cmd 的 EINVAL）。
 * @param {string[]} args 参数列表
 * @param {Record<string, string>} env 环境变量
 */
export function runPrisma(args, env) {
  const prismaCli = path.join(root, 'node_modules', 'prisma', 'build', 'index.js');
  execFileSync(process.execPath, [prismaCli, ...args], {
    cwd: root,
    env,
    stdio: 'inherit',
  });
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}` || process.argv[1]?.endsWith('db-push.mjs')) {
  const env = loadEnv();
  for (const moduleName of modules) {
    const schema = path.join(root, 'packages', 'prisma', moduleName, 'schema.prisma');
    console.log(`=== prisma db push: ${moduleName} ===`);
    runPrisma(['db', 'push', `--schema=${schema}`, '--skip-generate'], env);
  }
  console.log('=== db push 完成 ===');
}
