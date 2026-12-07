// PM2 单机部署配置：SQLite 单写者，API 固定 1 实例；前端静态文件由 Nginx 托管
module.exports = {
  apps: [
    {
      name: 'cms-server',
      cwd: './server',
      script: 'dist/main.js',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_memory_restart: '512M',
      env: {
        NODE_ENV: 'production',
        PORT: 3000,
        API_PREFIX: '/api',
      },
      error_file: './logs/error.log',
      out_file: './logs/out.log',
      merge_logs: true,
      time: true,
    },
  ],
};
