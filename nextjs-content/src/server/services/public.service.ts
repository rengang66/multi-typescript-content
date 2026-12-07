import { prisma } from '@/lib/db'
import { NotFoundError } from '@/lib/errors'
import { sanitizeContentHtml } from '@/lib/sanitize'
import { dateKey } from '@/lib/utils'

export interface PublicContentQuery {
  category?: string
  tag?: string
  keyword?: string
  page: number
  pageSize: number
}

/** 开放 API：已发布内容列表 */
export async function listPublishedContents(query: PublicContentQuery) {
  const where = {
    status: 'PUBLISHED',
    deletedAt: null,
    ...(query.category ? { category: { slug: query.category } } : {}),
    ...(query.tag ? { tags: { some: { tag: { name: query.tag } } } } : {}),
    ...(query.keyword
      ? { OR: [{ title: { contains: query.keyword } }, { summary: { contains: query.keyword } }] }
      : {})
  }
  const [rows, total] = await Promise.all([
    prisma.content.findMany({
      where,
      include: { category: { select: { slug: true, name: true } } },
      orderBy: [{ isTop: 'desc' }, { publishAt: 'desc' }, { publishedAt: 'desc' }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize
    }),
    prisma.content.count({ where })
  ])

  return {
    items: rows.map((row) => ({
      id: row.id,
      title: row.title,
      subtitle: row.subtitle,
      summary: row.summary,
      coverUrl: row.coverUrl,
      categoryId: row.categoryId,
      categorySlug: row.category.slug,
      categoryName: row.category.name,
      publishedAt: row.publishedAt,
      url: `/api/v1/contents/${row.id}`
    })),
    total,
    page: query.page,
    pageSize: query.pageSize
  }
}

/** 开放 API：内容详情（仅已发布，正文做 XSS 清洗） */
export async function getPublishedContent(id: string) {
  const content = await prisma.content.findFirst({
    where: { id, status: 'PUBLISHED', deletedAt: null },
    include: {
      category: { select: { id: true, name: true, slug: true } },
      tags: { include: { tag: true } }
    }
  })
  if (!content) throw new NotFoundError('内容不存在或未发布')
  return {
    id: content.id,
    title: content.title,
    subtitle: content.subtitle,
    summary: content.summary,
    coverUrl: content.coverUrl,
    body: sanitizeContentHtml(content.body),
    bodyFormat: content.bodyFormat,
    author: content.author,
    source: content.source,
    category: content.category,
    tags: content.tags.map((t) => t.tag.name),
    publishedAt: content.publishedAt,
    updatedAt: content.updatedAt,
    seo: {
      title: content.seoTitle,
      keywords: content.seoKeywords,
      description: content.seoDescription
    }
  }
}

/** 开放 API：栏目树（仅启用栏目） */
export async function listPublicCategories() {
  const rows = await prisma.category.findMany({
    where: { deletedAt: null, status: 'ACTIVE' },
    orderBy: [{ sort: 'asc' }, { name: 'asc' }],
    select: { id: true, parentId: true, name: true, slug: true, sort: true }
  })
  interface TreeNode {
    id: string
    parentId: string | null
    name: string
    slug: string
    sort: number
    children: TreeNode[]
  }
  const nodes = new Map<string, TreeNode>()
  rows.forEach((row) => nodes.set(row.id, { ...row, children: [] }))
  const roots: TreeNode[] = []
  rows.forEach((row) => {
    const node = nodes.get(row.id) as TreeNode
    if (row.parentId && nodes.has(row.parentId)) nodes.get(row.parentId)?.children.push(node)
    else roots.push(node)
  })
  return roots
}

/** 开放 API：指标上报（按天累加） */
export async function reportMetric(input: {
  contentId: string
  pv: number
  uv: number
  likes: number
  shares: number
}): Promise<void> {
  const content = await prisma.content.findFirst({ where: { id: input.contentId, deletedAt: null } })
  if (!content) throw new NotFoundError('内容不存在')
  const date = dateKey()
  await prisma.contentMetric.upsert({
    where: { contentId_date: { contentId: input.contentId, date } },
    create: {
      contentId: input.contentId,
      date,
      pv: input.pv,
      uv: input.uv,
      likes: input.likes,
      shares: input.shares
    },
    update: {
      pv: { increment: input.pv },
      uv: { increment: input.uv },
      likes: { increment: input.likes },
      shares: { increment: input.shares }
    }
  })
}
