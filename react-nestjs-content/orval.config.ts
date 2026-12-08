import { defineConfig } from 'orval';

/**
 * Orval：由 OpenAPI 契约生成前端 TanStack Query hooks 与 TS 类型。
 * 产物目录 packages/contracts/generated/frontend-sdk 不纳入 lint/tsc（生成代码不手改）。
 */
export default defineConfig({
  auth: {
    input: { target: './packages/contracts/openapi/auth.yaml' },
    output: {
      target: './packages/contracts/generated/frontend-sdk/auth.ts',
      client: 'react-query',
      httpClient: 'axios',
      mode: 'single',
      mock: false,
    },
  },
  content: {
    input: { target: './packages/contracts/openapi/content.yaml' },
    output: {
      target: './packages/contracts/generated/frontend-sdk/content.ts',
      client: 'react-query',
      httpClient: 'axios',
      mode: 'single',
      mock: false,
    },
  },
  publish: {
    input: { target: './packages/contracts/openapi/publish.yaml' },
    output: {
      target: './packages/contracts/generated/frontend-sdk/publish.ts',
      client: 'react-query',
      httpClient: 'axios',
      mode: 'single',
      mock: false,
    },
  },
  media: {
    input: { target: './packages/contracts/openapi/media.yaml' },
    output: {
      target: './packages/contracts/generated/frontend-sdk/media.ts',
      client: 'react-query',
      httpClient: 'axios',
      mode: 'single',
      mock: false,
    },
  },
  interaction: {
    input: { target: './packages/contracts/openapi/interaction.yaml' },
    output: {
      target: './packages/contracts/generated/frontend-sdk/interaction.ts',
      client: 'react-query',
      httpClient: 'axios',
      mode: 'single',
      mock: false,
    },
  },
  analytics: {
    input: { target: './packages/contracts/openapi/analytics.yaml' },
    output: {
      target: './packages/contracts/generated/frontend-sdk/analytics.ts',
      client: 'react-query',
      httpClient: 'axios',
      mode: 'single',
      mock: false,
    },
  },
  config: {
    input: { target: './packages/contracts/openapi/config.yaml' },
    output: {
      target: './packages/contracts/generated/frontend-sdk/config.ts',
      client: 'react-query',
      httpClient: 'axios',
      mode: 'single',
      mock: false,
    },
  },
});
