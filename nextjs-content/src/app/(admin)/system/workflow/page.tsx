import { requirePagePermission } from '@/lib/rbac'
import { listCategories } from '@/server/services/category.service'
import { listWorkflowsWithCategory } from '@/server/services/system.service'
import { safeJsonParse } from '@/lib/json'
import {
  WorkflowManager,
  type CategoryOption,
  type WorkflowRow,
  type WorkflowStepRow
} from '@/components/system/workflow-manager'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export const dynamic = 'force-dynamic'

interface RawStep {
  step?: number
  roleCodes?: string[]
  mode?: string
}

/** 解析工作流步骤 JSON（容错为可视化编辑所需结构） */
function parseSteps(raw: string): WorkflowStepRow[] {
  return safeJsonParse<RawStep[]>(raw, []).map((step, index) => ({
    step: typeof step.step === 'number' ? step.step : index + 1,
    roleCodes: Array.isArray(step.roleCodes) ? step.roleCodes : [],
    mode: step.mode === 'ALL' ? 'ALL' : 'ANY'
  }))
}

/** 审核流程管理页面：流程列表 + 可视化步骤编辑 */
export default async function WorkflowPage() {
  await requirePagePermission('system:workflow:manage')

  const [workflows, categories] = await Promise.all([listWorkflowsWithCategory(), listCategories()])

  const rows: WorkflowRow[] = workflows.map((workflow) => ({
    id: workflow.id,
    name: workflow.name,
    categoryId: workflow.categoryId,
    categoryName: workflow.categoryName,
    steps: parseSteps(workflow.steps),
    timeoutHours: workflow.timeoutHours,
    enabled: workflow.enabled
  }))

  const categoryOptions: CategoryOption[] = categories.map((category) => ({ id: category.id, name: category.name }))

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">审核流程</h1>
        <p className="text-sm text-muted-foreground">
          为栏目绑定多级审核流程；未绑定栏目的流程作为默认流程生效
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>流程列表</CardTitle>
        </CardHeader>
        <CardContent>
          <WorkflowManager workflows={rows} categories={categoryOptions} />
        </CardContent>
      </Card>
    </div>
  )
}
