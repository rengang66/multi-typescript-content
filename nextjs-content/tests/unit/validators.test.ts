import { describe, expect, it } from 'vitest'
import { buildModelSchema, type FieldDef } from '@/lib/validators/model'
import { contentBaseSchema } from '@/lib/validators/content'

describe('Zod 校验', () => {
  it('内容基础 schema 拒绝空标题与空正文', () => {
    const result = contentBaseSchema.safeParse({ title: '', body: '', categoryId: 'c1' })
    expect(result.success).toBe(false)
  })

  it('内容基础 schema 接受合法输入并填充默认值', () => {
    const result = contentBaseSchema.safeParse({
      title: '标题',
      body: '<p>正文</p>',
      categoryId: 'c1'
    })
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.bodyFormat).toBe('HTML')
      expect(result.data.tags).toEqual([])
    }
  })

  it('动态字段：必填缺失报错，选填缺失通过', () => {
    const fields: FieldDef[] = [
      { key: 'video_url', label: '视频地址', type: 'video', required: true },
      { key: 'reading_time', label: '时长', type: 'number', required: false }
    ]
    const schema = buildModelSchema(fields)
    expect(schema.safeParse({}).success).toBe(false)
    expect(schema.safeParse({ video_url: '/uploads/a.mp4' }).success).toBe(true)
  })

  it('动态字段：select 只接受选项值，number 做数值转换', () => {
    const fields: FieldDef[] = [
      {
        key: 'level',
        label: '级别',
        type: 'select',
        required: true,
        options: [{ label: '高', value: 'high' }]
      },
      { key: 'score', label: '评分', type: 'number', required: false }
    ]
    const schema = buildModelSchema(fields)
    expect(schema.safeParse({ level: 'low' }).success).toBe(false)
    const parsed = schema.safeParse({ level: 'high', score: '88' })
    expect(parsed.success).toBe(true)
    if (parsed.success) expect(parsed.data.score).toBe(88)
  })
})
