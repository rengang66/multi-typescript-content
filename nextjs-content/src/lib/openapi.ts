/** 开放 API 的 OpenAPI 3.0 文档（/api-docs 渲染） */
export const openApiDocument = {
  openapi: '3.0.3',
  info: {
    title: 'nextjs-content 开放 API',
    version: '1.0.0',
    description: '供站点 / App / 小程序拉取已发布内容与上报埋点。所有接口需签名鉴权。'
  },
  servers: [{ url: '/api/v1', description: '当前站点' }],
  security: [{ ApiKeyAuth: [] }],
  components: {
    securitySchemes: {
      ApiKeyAuth: {
        type: 'apiKey',
        in: 'header',
        name: 'X-App-Key',
        description: '配合 X-Timestamp、X-Sign 使用；签名串为 method\\npath\\ntimestamp\\nbody 的 HMAC-SHA256'
      }
    },
    schemas: {
      ContentSummary: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          title: { type: 'string' },
          summary: { type: 'string', nullable: true },
          coverUrl: { type: 'string', nullable: true },
          categoryId: { type: 'string' },
          publishedAt: { type: 'string', format: 'date-time', nullable: true },
          url: { type: 'string' }
        }
      },
      Error: {
        type: 'object',
        properties: {
          code: { type: 'string' },
          message: { type: 'string' }
        }
      }
    }
  },
  paths: {
    '/contents': {
      get: {
        summary: '内容列表（仅已发布）',
        parameters: [
          { name: 'category', in: 'query', schema: { type: 'string' }, description: '栏目 slug' },
          { name: 'tag', in: 'query', schema: { type: 'string' } },
          { name: 'keyword', in: 'query', schema: { type: 'string' } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'pageSize', in: 'query', schema: { type: 'integer', default: 10, maximum: 50 } }
        ],
        responses: {
          '200': { description: 'OK' },
          '401': { description: '签名校验失败', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
          '429': { description: '限流' }
        }
      }
    },
    '/contents/{id}': {
      get: {
        summary: '内容详情（含正文）',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          '200': { description: 'OK' },
          '404': { description: '内容不存在或未发布' }
        }
      }
    },
    '/categories': {
      get: {
        summary: '栏目树',
        responses: { '200': { description: 'OK' } }
      }
    },
    '/recommend/{code}': {
      get: {
        summary: '推荐位内容',
        parameters: [{ name: 'code', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: '按 sort 返回且过滤生效时间' } }
      }
    },
    '/metrics/report': {
      post: {
        summary: '埋点上报（按天累加）',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['contentId'],
                properties: {
                  contentId: { type: 'string' },
                  pv: { type: 'integer', minimum: 0 },
                  uv: { type: 'integer', minimum: 0 },
                  likes: { type: 'integer', minimum: 0 },
                  shares: { type: 'integer', minimum: 0 }
                }
              }
            }
          }
        },
        responses: { '200': { description: '上报成功' } }
      }
    }
  }
} as const
