import Link from 'next/link'
import { requirePagePermission } from '@/lib/rbac'
import { listCategories, listModels } from '@/server/services/category.service'
import { fieldDefsSchema, type FieldDef } from '@/lib/validators/model'
import { buttonVariants } from '@/components/ui/button'
import { ContentForm, type CategoryOption, type ModelOption } from '@/components/content/content-form'

export const dynamic = 'force-dynamic'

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

/** 新建内容页：仅展示已绑定内容模型的栏目 */
export default async function ContentCreatePage() {
  await requirePagePermission('content:article:create')

  const [categories, models] = await Promise.all([listCategories(), listModels()])

  const categoryOptions: CategoryOption[] = categories
    .filter((item) => item.modelId)
    .map((item) => ({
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">新建内容</h1>
          <p className="text-sm text-muted-foreground">保存后内容为草稿状态，可提交审核或继续编辑</p>
        </div>
        <Link href="/content" className={buttonVariants({ variant: 'outline' })}>
          返回列表
        </Link>
      </div>

      {categoryOptions.length === 0 ? (
        <div className="rounded-md border bg-muted/20 p-6 text-sm text-muted-foreground">
          暂无可用栏目，请先在「栏目管理」中创建栏目并绑定内容模型。
        </div>
      ) : (
        <ContentForm mode="create" categories={categoryOptions} models={modelOptions} />
      )}
    </div>
  )
}
