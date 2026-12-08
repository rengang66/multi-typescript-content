/** Jest 配置：同时覆盖 apps/cms-server 与 libs 下的单元测试 */
module.exports = {
  rootDir: __dirname,
  testEnvironment: 'node',
  roots: ['<rootDir>/src', '<rootDir>/../../libs'],
  testMatch: ['**/*.spec.ts'],
  moduleFileExtensions: ['ts', 'js', 'json'],
  transform: {
    '^.+\\.ts$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.json', isolatedModules: true }],
  },
  collectCoverageFrom: ['<rootDir>/src/**/*.ts', '<rootDir>/../../libs/**/src/**/*.ts'],
  testTimeout: 20000,
};
