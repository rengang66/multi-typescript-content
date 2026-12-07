/**
 * PM2 双进程配置：web（Next.js）+ worker（定时任务）
 * 启动：pm2 start ecosystem.config.js
 */
module.exports = {
  apps: [
    {
      name: 'cms-web',
      script: 'node_modules/next/dist/bin/next',
      args: 'start -p 3000',
      instances: 1,
      exec_mode: 'fork',
      env: { NODE_ENV: 'production' },
      max_memory_restart: '1G'
    },
    {
      name: 'cms-worker',
      script: 'node_modules/tsx/dist/cli.mjs',
      args: 'scripts/worker.ts',
      instances: 1,
      exec_mode: 'fork',
      env: { NODE_ENV: 'production' },
      max_memory_restart: '512M'
    }
  ]
}
