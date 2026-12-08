import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv, modules, runPrisma } from './db-push.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const env = loadEnv();

// 1) 建表：七个模块依次 prisma db push
for (const moduleName of modules) {
  const schema = path.join(root, 'packages', 'prisma', moduleName, 'schema.prisma');
  console.log(`=== db push: ${moduleName} ===`);
  runPrisma(['db', 'push', `--schema=${schema}`, '--skip-generate'], env);
}

// 2) 执行模块内的 raw SQL 迁移（FTS5 等）
const migrationsRoot = path.join(root, 'packages', 'prisma', 'migrations');
for (const moduleName of modules) {
  const dir = path.join(migrationsRoot, moduleName);
  if (!fs.existsSync(dir)) continue;
  const files = fs.readdirSync(dir).filter((name) => name.endsWith('.sql')).sort();
  for (const file of files) {
    const schema = path.join(root, 'packages', 'prisma', moduleName, 'schema.prisma');
    console.log(`=== db execute: ${moduleName}/${file} ===`);
    try {
      runPrisma(['db', 'execute', `--schema=${schema}`, `--file=${path.join(dir, file)}`], env);
    } catch (error) {
      console.warn(`[warn] ${moduleName}/${file} 执行失败：${error.message}`);
    }
  }
}

// 3) 生成客户端（幂等）
execFileSync(process.execPath, ['scripts/generate-clients.mjs'], {
  cwd: root,
  env,
  stdio: 'inherit',
});

console.log('=== 数据库初始化完成，可执行 npm run db:seed 写入初始数据 ===');
