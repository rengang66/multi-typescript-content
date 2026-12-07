import { requirePagePermission } from '@/lib/rbac'
import { listSensitiveWords } from '@/server/services/system.service'
import { SensitiveWordsManager, type SensitiveWordRow } from '@/components/system/sensitive-words-manager'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export const dynamic = 'force-dynamic'

/** 敏感词管理页面：批量导入 + 列表启停/删除 */
export default async function SensitiveWordsPage() {
  await requirePagePermission('system:sensitive:manage')

  const words = await listSensitiveWords()
  const rows: SensitiveWordRow[] = words.map((word) => ({
    id: word.id,
    word: word.word,
    category: word.category,
    enabled: word.enabled
  }))

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">敏感词</h1>
        <p className="text-sm text-muted-foreground">提交审核时会检测敏感词并记录命中项，共 {rows.length} 个词条</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>词条管理</CardTitle>
        </CardHeader>
        <CardContent>
          <SensitiveWordsManager words={rows} />
        </CardContent>
      </Card>
    </div>
  )
}
