'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ROLE_CODES } from '@/lib/validators/enums'
import { deleteWorkflowAction, saveWorkflowAction } from '@/server/actions/system'

export interface WorkflowStepRow {
  step: number
  roleCodes: string[]
  mode: 'ANY' | 'ALL'
}

export interface WorkflowRow {
  id: string
  name: string
  categoryId: string | null
  categoryName: string | null
  steps: WorkflowStepRow[]
  timeoutHours: number | null
  enabled: boolean
}

export interface CategoryOption {
  id: string
  name: string
}

export interface WorkflowManagerProps {
  workflows: WorkflowRow[]
  categories: CategoryOption[]
}

interface StepDraft {
  roleCodes: string[]
  mode: 'ANY' | 'ALL'
}

interface FormState {
  id: string
  name: string
  categoryId: string
  timeoutHours: string
  enabled: boolean
  steps: StepDraft[]
}

const ROLE_LABELS: Record<string, string> = {
  ADMIN: '管理员',
  EDITOR: '编辑',
  AUDITOR: '审核',
  OPERATOR: '运营'
}

const EMPTY_FORM: FormState = {
  id: '',
  name: '',
  categoryId: '',
  timeoutHours: '',
  enabled: true,
  steps: [{ roleCodes: ['AUDITOR'], mode: 'ANY' }]
}

/** 审核流程管理：列表、可视化步骤编辑、删除 */
export function WorkflowManager({ workflows, categories }: WorkflowManagerProps) {
  const router = useRouter()
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  /** 开始编辑流程 */
  function startEdit(workflow: WorkflowRow): void {
    setForm({
      id: workflow.id,
      name: workflow.name,
      categoryId: workflow.categoryId ?? '',
      timeoutHours: workflow.timeoutHours === null ? '' : String(workflow.timeoutHours),
      enabled: workflow.enabled,
      steps:
        workflow.steps.length > 0
          ? workflow.steps.map((step) => ({ roleCodes: step.roleCodes, mode: step.mode }))
          : [{ roleCodes: ['AUDITOR'], mode: 'ANY' }]
    })
    setMessage(null)
    setError(null)
  }

  /** 重置为新建模式 */
  function resetForm(): void {
    setForm(EMPTY_FORM)
    setMessage(null)
    setError(null)
  }

  /** 切换某个步骤的角色勾选 */
  function toggleStepRole(index: number, roleCode: string): void {
    setForm((prev) => ({
      ...prev,
      steps: prev.steps.map((step, i) =>
        i === index
          ? {
              ...step,
              roleCodes: step.roleCodes.includes(roleCode)
                ? step.roleCodes.filter((code) => code !== roleCode)
                : [...step.roleCodes, roleCode]
            }
          : step
      )
    }))
  }

  /** 修改步骤的审核模式 */
  function setStepMode(index: number, mode: 'ANY' | 'ALL'): void {
    setForm((prev) => ({
      ...prev,
      steps: prev.steps.map((step, i) => (i === index ? { ...step, mode } : step))
    }))
  }

  /** 新增一个审核步骤 */
  function addStep(): void {
    setForm((prev) => ({ ...prev, steps: [...prev.steps, { roleCodes: ['AUDITOR'], mode: 'ANY' }] }))
  }

  /** 删除指定步骤 */
  function removeStep(index: number): void {
    setForm((prev) => ({ ...prev, steps: prev.steps.filter((_, i) => i !== index) }))
  }

  /** 提交新建/更新流程 */
  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    setMessage(null)
    setError(null)

    if (form.steps.length === 0) {
      setError('至少配置一个审核步骤')
      return
    }
    if (form.steps.some((step) => step.roleCodes.length === 0)) {
      setError('每个步骤至少选择一个角色')
      return
    }
    let timeoutHours: number | undefined
    if (form.timeoutHours.trim() !== '') {
      const parsed = Number(form.timeoutHours)
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 720) {
        setError('超时时间需为 1-720 之间的整数小时')
        return
      }
      timeoutHours = parsed
    }

    setSubmitting(true)
    try {
      const result = await saveWorkflowAction({
        ...(form.id ? { id: form.id } : {}),
        name: form.name.trim(),
        categoryId: form.categoryId || undefined,
        steps: form.steps.map((step, index) => ({
          step: index + 1,
          roleCodes: step.roleCodes,
          mode: step.mode
        })),
        timeoutHours,
        enabled: form.enabled
      })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setMessage(`流程「${form.name.trim()}」已保存`)
      setForm(EMPTY_FORM)
      router.refresh()
    } catch {
      setError('保存失败，请稍后重试')
    } finally {
      setSubmitting(false)
    }
  }

  /** 删除流程（软删除） */
  async function handleDelete(workflow: WorkflowRow): Promise<void> {
    if (!window.confirm(`确认删除流程「${workflow.name}」？`)) return
    setMessage(null)
    setError(null)
    try {
      const result = await deleteWorkflowAction({ id: workflow.id })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setMessage(`流程「${workflow.name}」已删除`)
      if (form.id === workflow.id) setForm(EMPTY_FORM)
      router.refresh()
    } catch {
      setError('删除失败，请稍后重试')
    }
  }

  return (
    <div className="space-y-6">
      {(message || error) && (
        <div
          className={
            error
              ? 'rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive'
              : 'rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700'
          }
        >
          {error ?? message}
        </div>
      )}

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>流程名称</TableHead>
            <TableHead>绑定栏目</TableHead>
            <TableHead>步骤</TableHead>
            <TableHead>超时</TableHead>
            <TableHead>状态</TableHead>
            <TableHead>操作</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {workflows.map((workflow) => (
            <TableRow key={workflow.id}>
              <TableCell className="font-medium">{workflow.name}</TableCell>
              <TableCell>{workflow.categoryName ?? '默认流程'}</TableCell>
              <TableCell className="max-w-[320px] text-xs text-muted-foreground">
                {workflow.steps.map((step) => `第${step.step}步 ${step.roleCodes.join('/')}(${step.mode})`).join(' → ')}
              </TableCell>
              <TableCell>{workflow.timeoutHours === null ? '-' : `${workflow.timeoutHours} 小时`}</TableCell>
              <TableCell>
                <Badge variant={workflow.enabled ? 'success' : 'secondary'}>
                  {workflow.enabled ? '启用' : '停用'}
                </Badge>
              </TableCell>
              <TableCell>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="outline" onClick={() => startEdit(workflow)}>
                    编辑
                  </Button>
                  <Button size="sm" variant="destructive" onClick={() => handleDelete(workflow)}>
                    删除
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
          {workflows.length === 0 && (
            <TableRow>
              <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                暂无审核流程
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>

      <form onSubmit={handleSubmit} className="space-y-4 rounded-md border p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">{form.id ? '编辑流程' : '新建流程'}</h3>
          {form.id && (
            <Button type="button" size="sm" variant="ghost" onClick={resetForm}>
              取消编辑
            </Button>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="space-y-1.5">
            <Label htmlFor="workflow-name">流程名称 *</Label>
            <Input
              id="workflow-name"
              value={form.name}
              onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
              placeholder="如 新闻稿件三级审核"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="workflow-category">绑定栏目</Label>
            <Select
              id="workflow-category"
              value={form.categoryId}
              onChange={(e) => setForm((prev) => ({ ...prev, categoryId: e.target.value }))}
            >
              <option value="">默认流程（不绑定栏目）</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="workflow-timeout">超时提醒（小时）</Label>
            <Input
              id="workflow-timeout"
              type="number"
              min={1}
              max={720}
              value={form.timeoutHours}
              onChange={(e) => setForm((prev) => ({ ...prev, timeoutHours: e.target.value }))}
              placeholder="留空表示不限"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="workflow-enabled">状态</Label>
            <Select
              id="workflow-enabled"
              value={form.enabled ? 'true' : 'false'}
              onChange={(e) => setForm((prev) => ({ ...prev, enabled: e.target.value === 'true' }))}
            >
              <option value="true">启用</option>
              <option value="false">停用</option>
            </Select>
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Label>审核步骤 *</Label>
            <Button type="button" size="sm" variant="outline" onClick={addStep}>
              添加步骤
            </Button>
          </div>

          {form.steps.map((step, index) => (
            <div key={index} className="space-y-2 rounded-md border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-medium">第 {index + 1} 步</span>
                <div className="flex items-center gap-2">
                  <Select
                    value={step.mode}
                    onChange={(e) => setStepMode(index, e.target.value === 'ALL' ? 'ALL' : 'ANY')}
                    className="h-8 w-40"
                  >
                    <option value="ANY">任一角色通过(ANY)</option>
                    <option value="ALL">全部角色通过(ALL)</option>
                  </Select>
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    disabled={form.steps.length <= 1}
                    onClick={() => removeStep(index)}
                  >
                    移除
                  </Button>
                </div>
              </div>
              <div className="flex flex-wrap gap-4">
                {ROLE_CODES.map((code) => (
                  <label key={code} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={step.roleCodes.includes(code)}
                      onChange={() => toggleStepRole(index, code)}
                    />
                    {ROLE_LABELS[code] ?? code}
                    <span className="text-xs text-muted-foreground">{code}</span>
                  </label>
                ))}
              </div>
            </div>
          ))}
          {form.steps.length === 0 && <p className="text-sm text-muted-foreground">还没有步骤，请先添加</p>}
        </div>

        <Button type="submit" disabled={submitting}>
          {submitting ? '保存中…' : form.id ? '保存修改' : '创建流程'}
        </Button>
      </form>
    </div>
  )
}
