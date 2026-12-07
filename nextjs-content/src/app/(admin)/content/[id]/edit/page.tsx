import Link from 'next/link'
import { notFound } from 'next/navigation'
import { hasPermission, requirePagePermission } from '@/lib/rbac'
import { listCategories, listModels } from '@/server/services/category.service'
import { getContentForEdit } from '@/server/services/content.service'
import { CONTENT_STATUS_LABELS, type ContentStatus } from '@/lib/validators/enums'
import { fieldDefsSchema, type FieldDef } from '@/lib/validators/model'
import { formatDateTime } from '@/lib/utils'
import { safeJsonParse } from '@/lib/json'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ContentForm, type CategoryOption, type ContentFormValues, type ModelOption } from '@/components/content/content-form'
import { ContentRowActions } from '@/components/content/content-row-actions'

export const dynamic = 'force-dynamic'

type BadgeVariant = 'default' | 'secondary' | 'destructive' | 'success' | 'warning' | 'outline'

/** 内容状态 -> 徽标样式 */
const STATUS_VARIANTS: Record<string, BadgeVariant> = {
  DRAFT: 'secondary',
  PENDING: 'warning',
  APPROVED: 'default',
  REJECTED: 'destructive',
  PUBLISHED: 'success',
  OFFLINE: 'outline',
  ARCHIVED: 'outline'
}

/** 解析模型字段 JSON，结构异常时退化为空数组 */
function parseFields(raw: string): FieldDef[] {
  try {
    const parsed: unknown = JSON.parse(raw)
    const result = fieldDefsSchema.safeParse(parsed)
    return result.success ? result.data : []
  } catch {
    return []
  }
}

/** Date 转 datetime-local 输入值（yyyy-MM-ddTHH:mm） */
function toDateTimeLocal(value: Date | null): string {
  if (!value) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}T${pad(value.getHours())}:${pad(value.getMinutes())}`
}

interface ContentEditPageProps {
  params: { id: string }
}

/** 编辑内容页：表单 + 状态信息 + 快捷操作 */
export default async function ContentEditPage({ params }: ContentEditPageProps) {
  const user = await requirePagePermission('content:article:update')
  const content = await getContentForEdit(params.id).catch(() => null)
  if (!content) notFound()

  const [categories, models, canCreate, canDelete, canPublish] = await Promise.all([
    listCategories(),
    listModels(),
    hasPermission(user.id, 'content:article:create'),
    hasPermission(user.id, 'content:article:delete'),
    hasPermission(user.id, 'content:article:publish')
  ])

  const categoryOptions: CategoryOption[] = categories.map((item) => ({
    id: item.id,
    name: item.name,
    modelId: item.modelId,
    modelLabel: item.model?.label ?? null
  }))

  const modelOptions: ModelOption[] = models.map((item) => ({
    id: item.id,
    label: item.label,
    fields: parseFields(item.fields)
  }))

  const initial: Partial<ContentFormValues> = {
    title: content.title,
    subtitle: content.subtitle ?? '',
    summary: content.summary ?? '',
    coverUrl: content.coverUrl ?? '',
    body: content.body,
    bodyFormat: content.bodyFormat === 'MARKDOWN' ? 'MARKDOWN' : 'HTML',
    categoryId: content.categoryId,
    tags: content.tags.map((item) => item.tag.name).join(', '),
    author: content.author ?? '',
    source: content.source ?? '',
    isOriginal: content.isOriginal,
    keywords: content.keywords ?? '',
    seoTitle: content.seoTitle ?? '',
    seoKeywords: content.seoKeywords ?? '',
    seoDescription: content.seoDescription ?? '',
    weight: content.weight,
    isTop: content.isTop,
    isRecommend: content.isRecommend,
    publishAt: toDateTimeLocal(content.publishAt),
    offlineAt: toDateTimeLocal(content.offlineAt),
    extraFields: safeJsonParse<Record<string, unknown>>(content.extraFields, {})
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">编辑内容</h1>
          <p className="truncate text-sm text-muted-foreground">{content.title}</p>
        </div>
        <Link href="/content" className={buttonVariants({ variant: 'outline' })}>
          返回列表
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0">
          <ContentForm
            mode="edit"
            contentId={content.id}
            status={content.status}
            categories={categoryOptions}
            models={modelOptions}
            initial={initial}
          />
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>内容信息</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">状态</span>
                <Badge variant={STATUS_VARIANTS[content.status] ?? 'outline'}>
                  {CONTENT_STATUS_LABELS[content.status as ContentStatus] ?? content.status}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">当前版本</span>
                <span>v{content.currentVersion}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">创建时间</span>
                <span>{formatDateTime(content.createdAt)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">更新时间</span>
                <span>{formatDateTime(content.updatedAt)}</span>
              </div>
              {content.status === 'PENDING' && (
                <p className="rounded-md bg-amber-50 px-2 py-1 text-xs text-amber-700">
                  审核中的内容不可编辑，请等待审核结果或撤回。
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>快捷操作</CardTitle>
            </CardHeader>
            <CardContent>
              <ContentRowActions
                id={content.id}
                status={content.status}
                layout="stack"
                permissions={{
                  view: true,
                  update: true,
                  delete: canDelete,
                  publish: canPublish,
                  create: canCreate
                }}
              />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
