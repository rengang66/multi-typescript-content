import { openApiDocument } from '@/lib/openapi'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

interface DocParameter {
  name: string
  in: string
  required?: boolean
  description?: string
  schema?: { type?: string; default?: unknown; maximum?: number }
}

interface DocOperation {
  summary?: string
  parameters?: DocParameter[]
  requestBody?: {
    required?: boolean
    content?: Record<string, { schema?: unknown }>
  }
  responses?: Record<string, { description?: string }>
}

type PathItem = Record<string, DocOperation>

const METHOD_STYLES: Record<string, string> = {
  get: 'bg-emerald-100 text-emerald-700',
  post: 'bg-blue-100 text-blue-700',
  put: 'bg-amber-100 text-amber-700',
  patch: 'bg-amber-100 text-amber-700',
  delete: 'bg-red-100 text-red-700'
}

const BASE_ORIGIN = 'http://localhost:3000'

/** 生成接口的 curl 示例 */
function buildCurl(method: string, path: string, operation: DocOperation, serverUrl: string): string {
  const queryParameters = (operation.parameters ?? []).filter((param) => param.in === 'query')
  const query = queryParameters.length
    ? `?${queryParameters
        .map((param) => {
          const value = param.schema?.default !== undefined ? String(param.schema.default) : `<${param.name}>`
          return `${param.name}=${value}`
        })
        .join('&')}`
    : ''
  const url = `${BASE_ORIGIN}${serverUrl}${path}${query}`
  const lines = [`curl -X ${method.toUpperCase()} '${url}'`]
  if (operation.requestBody) {
    lines.push(`  -H 'Content-Type: application/json'`, `  -d '<请求体 JSON>'`)
  }
  lines.push(
    `  -H 'X-App-Key: <appKey>'`,
    `  -H 'X-Timestamp: <unix 秒级时间戳>'`,
    `  -H 'X-Sign: <HMAC-SHA256 签名>'`
  )
  return lines.join(' \\\n')
}

/** 开放 API 文档页（公开访问，不依赖 Swagger UI） */
export default function ApiDocsPage() {
  const serverUrl = openApiDocument.servers[0]?.url ?? ''
  const security = openApiDocument.components.securitySchemes.ApiKeyAuth
  const paths = openApiDocument.paths as unknown as Record<string, PathItem>
  const endpoints = Object.entries(paths).flatMap(([path, item]) =>
    Object.entries(item).map(([method, operation]) => ({ path, method, operation }))
  )
  const schemas = openApiDocument.components.schemas as unknown as Record<string, unknown>

  const preClass =
    'overflow-x-auto rounded-md bg-slate-900 p-3 text-xs leading-6 text-slate-100 whitespace-pre-wrap break-all'

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-semibold">{openApiDocument.info.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          版本 {openApiDocument.info.version} · {openApiDocument.info.description}
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>服务器地址</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p className="font-mono">{serverUrl}</p>
            <p className="text-muted-foreground">
              示例中的域名使用 {BASE_ORIGIN}，线上部署时替换为实际域名；所有路径均以 `{serverUrl}` 为前缀。
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>鉴权签名</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>
              请求头 <span className="font-mono">{security.name}</span> 传应用 Key（{security.in}），并配合
              <span className="font-mono"> X-Timestamp</span>、<span className="font-mono">X-Sign</span> 使用。
            </p>
            <p className="text-muted-foreground">{security.description}</p>
            <p className="text-muted-foreground">
              签名串为四行拼接：请求方法、请求路径、时间戳、请求体（GET 传空字符串），使用应用密钥做 HMAC-SHA256 后取十六进制串。
            </p>
            <p className="text-muted-foreground">每个应用 Key 有独立限流（次/分钟），超限返回 429。</p>
          </CardContent>
        </Card>
      </div>

      <div className="space-y-4">
        <h2 className="text-lg font-semibold">接口列表</h2>
        {endpoints.map(({ path, method, operation }) => {
          const requestSchema = operation.requestBody?.content?.['application/json']?.schema
          return (
            <Card key={`${method}-${path}`}>
              <CardHeader className="gap-2">
                <div className="flex flex-wrap items-center gap-3">
                  <span
                    className={`rounded px-2 py-0.5 font-mono text-xs font-semibold uppercase ${
                      METHOD_STYLES[method] ?? 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {method}
                  </span>
                  <span className="font-mono text-sm">
                    {serverUrl}
                    {path}
                  </span>
                  <span className="text-sm text-muted-foreground">{operation.summary}</span>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {operation.parameters && operation.parameters.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-sm font-medium">请求参数</p>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>参数</TableHead>
                          <TableHead>位置</TableHead>
                          <TableHead>必填</TableHead>
                          <TableHead>类型</TableHead>
                          <TableHead>说明</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {operation.parameters.map((param) => (
                          <TableRow key={`${param.in}-${param.name}`}>
                            <TableCell className="font-mono text-xs">{param.name}</TableCell>
                            <TableCell className="text-xs text-muted-foreground">{param.in}</TableCell>
                            <TableCell className="text-xs">{param.required ? '是' : '否'}</TableCell>
                            <TableCell className="text-xs text-muted-foreground">{param.schema?.type ?? '-'}</TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {param.description ?? '-'}
                              {param.schema?.maximum !== undefined && `（最大值 ${param.schema.maximum}）`}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}

                {requestSchema !== undefined && (
                  <div className="space-y-2">
                    <p className="text-sm font-medium">
                      请求体{operation.requestBody?.required ? '（必填）' : ''}
                    </p>
                    <pre className={preClass}>{JSON.stringify(requestSchema, null, 2)}</pre>
                  </div>
                )}

                {operation.responses && (
                  <div className="space-y-2">
                    <p className="text-sm font-medium">响应</p>
                    <div className="space-y-1 text-sm">
                      {Object.entries(operation.responses).map(([status, response]) => (
                        <div key={status} className="flex items-start gap-3">
                          <Badge variant={status.startsWith('2') ? 'success' : 'destructive'}>{status}</Badge>
                          <span className="text-muted-foreground">{response.description ?? '-'}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <p className="text-sm font-medium">示例请求</p>
                  <pre className={preClass}>{buildCurl(method, path, operation, serverUrl)}</pre>
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      <div className="space-y-4">
        <h2 className="text-lg font-semibold">数据结构</h2>
        <div className="grid gap-4 lg:grid-cols-2">
          {Object.entries(schemas).map(([name, schema]) => (
            <Card key={name}>
              <CardHeader>
                <CardTitle className="font-mono text-sm">{name}</CardTitle>
              </CardHeader>
              <CardContent>
                <pre className={preClass}>{JSON.stringify(schema, null, 2)}</pre>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  )
}
