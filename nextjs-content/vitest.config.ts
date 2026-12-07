import { defineConfig } from 'vitest/config'
import path from 'node:path'

// Vitest 单元测试配置：仅跑 tests/unit，使用 Node 环境
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.test.ts'],
    globals: false,
    reporters: ['default']
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src')
    }
  }
})
