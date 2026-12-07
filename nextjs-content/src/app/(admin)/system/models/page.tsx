import { requirePagePermission } from '@/lib/rbac'
import { listModels } from '@/server/services/category.service'
import { safeJsonParse } from '@/lib/json'
import { ModelManager, type ModelRow } from '@/components/system/model-manager'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export const dynamic = 'force-dynamic'

/** 内容模型管理页面：模型列表 + 字段 JSON 编辑 */
export default async function ModelsPage() {
  await requirePagePermission('model:manage')

  const models = await listModels()
  const rows: ModelRow[] = models.map((model) => ({
    id: model.id,
    name: model.name,
    label: model.label,
    fields: model.fields,
    fieldCount: safeJsonParse<unknown[]>(model.fields, []).length,
    contentCount: model._count.contents
  }))

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">内容模型</h1>
        <p className="text-sm text-muted-foreground">
          定义内容的自定义字段结构；修改类型或删除有数据的字段时系统会要求二次确认
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>模型列表</CardTitle>
        </CardHeader>
        <CardContent>
          <ModelManager models={rows} />
        </CardContent>
      </Card>
    </div>
  )
}
