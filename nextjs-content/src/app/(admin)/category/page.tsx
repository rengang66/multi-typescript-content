import { getConfig } from '@/lib/config'
import { requirePagePermission } from '@/lib/rbac'
import { parseJson } from '@/lib/json'
import { fieldDefsSchema, type FieldDef } from '@/lib/validators/model'
import { listCategories, listCategoryTree, listModels } from '@/server/services/category.service'
import {
  CategoryManager,
  type CategoryNodeView,
  type CategoryOption,
  type ModelOption
} from '@/components/category/category-manager'

export const dynamic = 'force-dynamic'

/**
 * 栏目管理页：栏目树 + 内容模型 + 父级选项，交由客户端组件完成增删改移
 */
export default async function CategoryPage() {
  await requirePagePermission('category:manage')

  const [tree, categories, models, configSiteId] = await Promise.all([
    listCategoryTree(),
    listCategories(),
    listModels(),
    getConfig<string>('site.defaultSiteId')
  ])

  const modelLabelMap = new Map<string, string | null>(
    categories.map((item) => [item.id, item.model?.label ?? null] as const)
  )

  /** 递归转换栏目树为可序列化结构（Date 不传给客户端） */
  const toNodeView = (node: (typeof tree)[number]): CategoryNodeView => ({
    id: node.id,
    siteId: node.siteId,
    parentId: node.parentId,
    name: node.name,
    slug: node.slug,
    modelId: node.modelId,
    modelLabel: modelLabelMap.get(node.id) ?? null,
    sort: node.sort,
    status: node.status,
    seoTitle: node.seoTitle,
    seoKeywords: node.seoKeywords,
    seoDescription: node.seoDescription,
    children: node.children.map(toNodeView)
  })

  const categoryOptions: CategoryOption[] = categories.map((item) => ({
    id: item.id,
    siteId: item.siteId,
    parentId: item.parentId,
    name: item.name,
    slug: item.slug,
    modelId: item.modelId,
    modelLabel: modelLabelMap.get(item.id) ?? null,
    sort: item.sort,
    status: item.status,
    seoTitle: item.seoTitle,
    seoKeywords: item.seoKeywords,
    seoDescription: item.seoDescription
  }))

  const modelOptions: ModelOption[] = models.map((model) => ({
    id: model.id,
    name: model.name,
    label: model.label,
    fieldCount: parseJson<FieldDef[]>(model.fields, fieldDefsSchema, []).length
  }))

  const defaultSiteId = configSiteId || categories[0]?.siteId || ''

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">栏目管理</h1>
        <p className="text-sm text-muted-foreground">维护站点栏目树、绑定内容模型与 SEO 信息</p>
      </div>

      <CategoryManager
        tree={tree.map(toNodeView)}
        categories={categoryOptions}
        models={modelOptions}
        defaultSiteId={defaultSiteId}
      />
    </div>
  )
}
