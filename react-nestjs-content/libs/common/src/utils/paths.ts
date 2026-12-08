import fs from 'node:fs';
import path from 'node:path';

let cachedRoot: string | null = null;

/**
 * 定位 Monorepo 根目录（含 workspaces 的 package.json），兼容开发与编译产物运行。
 * @returns 仓库根绝对路径
 */
export function workspaceRoot(): string {
  if (cachedRoot) return cachedRoot;
  for (const start of [process.cwd(), __dirname]) {
    let dir = start;
    for (let depth = 0; depth < 8; depth += 1) {
      const pkgPath = path.join(dir, 'package.json');
      if (fs.existsSync(pkgPath)) {
        try {
          const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { workspaces?: unknown };
          if (pkg.workspaces) {
            cachedRoot = dir;
            return dir;
          }
        } catch {
          // 忽略损坏的 package.json，继续向上查找
        }
      }
      const parent = path.dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
  }
  cachedRoot = process.cwd();
  return cachedRoot;
}

/**
 * 解析运行时目录（媒体、报表、备份）：环境变量支持相对仓库根。
 * @param envKey 环境变量名
 * @param fallback 默认相对路径
 */
export function resolveRuntimePath(envKey: string, fallback: string): string {
  const raw = process.env[envKey] || fallback;
  return path.isAbsolute(raw) ? raw : path.resolve(workspaceRoot(), raw);
}

/**
 * 解析 SQLite 数据库 URL：相对路径按仓库根展开为绝对路径，避免 Prisma 以 schema 目录为基准导致找不到库文件。
 * @param envKey 环境变量名（形如 AUTH_DB_URL）
 * @returns Prisma 可用的数据库 URL
 */
export function resolveDatabaseUrl(envKey: string): string {
  const raw = process.env[envKey];
  if (!raw) throw new Error(`缺少环境变量 ${envKey}（参考 .env.example）`);
  if (!raw.startsWith('file:')) return raw;
  const filePath = raw.slice('file:'.length);
  if (path.isAbsolute(filePath)) return raw;
  const absolute = path.resolve(workspaceRoot(), filePath);
  ensureDir(path.dirname(absolute));
  return `file:${absolute}`;
}

/**
 * 确保目录存在。
 * @param dir 目录绝对路径
 */
export function ensureDir(dir: string): string {
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}
