import { requirePagePermission } from '@/lib/rbac'
import { getAllConfigs } from '@/server/services/system.service'
import { ConfigManager } from '@/components/system/config-manager'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export const dynamic = 'force-dynamic'

/** 系统配置页面：按 key 渲染编辑表单，保存后热刷新内存配置 */
export default async function ConfigPage() {
  await requirePagePermission('system:config:manage')

  const configs = await getAllConfigs()

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">系统配置</h1>
        <p className="text-sm text-muted-foreground">修改上传限制、审核超时、敏感词开关等运行时配置，保存后立即热刷新</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>配置项</CardTitle>
        </CardHeader>
        <CardContent>
          <ConfigManager configs={configs} />
        </CardContent>
      </Card>
    </div>
  )
}
