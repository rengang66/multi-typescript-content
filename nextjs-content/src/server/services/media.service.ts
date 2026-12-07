import type { Media, Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'
import { ConflictError, NotFoundError } from '@/lib/errors'
import { storage } from '@/lib/storage'
import { logOp } from './log.service'
import { rebuildMediaReferences } from './content.service'

export interface CreateMediaInput {
  buffer: Buffer
  originalName: string
  mime: string
  ext: string
  folder?: string
  width?: number
  height?: number
  duration?: number
}

/**
 * 落盘 + 写媒体表（文件先落盘，再写库）
 */
export async function createMedia(input: CreateMediaInput, userId: string): Promise<Media> {
  const saved = await storage.save(input.buffer, input.ext, input.folder)
  return prisma.media.create({
    data: {
      filename: saved.relativePath.split('/').pop() ?? saved.relativePath,
      originalName: input.originalName,
      mimeType: input.mime,
      size: input.buffer.length,
      url: saved.url,
      folder: input.folder ?? '/',
      width: input.width ?? null,
      height: input.height ?? null,
      duration: input.duration ?? null,
      uploadedBy: userId
    }
  })
}

export interface MediaListQuery {
  page: number
  pageSize: number
  folder?: string
  keyword?: string
}

/** 媒体库列表 */
export async function listMedia(query: MediaListQuery) {
  const where: Prisma.MediaWhereInput = { deletedAt: null }
  if (query.folder && query.folder !== '/') where.folder = query.folder
  if (query.keyword) where.originalName = { contains: query.keyword }
  const [items, total] = await Promise.all([
    prisma.media.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize
    }),
    prisma.media.count({ where })
  ])
  return { items, total, page: query.page, pageSize: query.pageSize }
}

/** 查询媒体被哪些内容引用 */
export async function getMediaReferences(mediaId: string) {
  const refs = await prisma.mediaReference.findMany({ where: { mediaId } })
  const contentIds = refs.filter((r) => r.refType === 'CONTENT').map((r) => r.refId)
  if (contentIds.length === 0) return []
  return prisma.content.findMany({
    where: { id: { in: contentIds }, deletedAt: null },
    select: { id: true, title: true, status: true }
  })
}

/** 删除媒体：被引用时禁止删除并返回引用列表 */
export async function deleteMedia(mediaId: string, userId: string): Promise<void> {
  const media = await prisma.media.findFirst({ where: { id: mediaId, deletedAt: null } })
  if (!media) throw new NotFoundError('媒体不存在')
  const references = await getMediaReferences(mediaId)
  if (references.length > 0) {
    const titles = references.map((r) => r.title).join('、')
    throw new ConflictError(`媒体被 ${references.length} 篇内容引用，无法删除：${titles}`)
  }
  await prisma.$transaction(async (tx) => {
    await tx.media.update({ where: { id: mediaId }, data: { deletedAt: new Date() } })
    await logOp(tx, {
      userId,
      action: 'media.delete',
      targetType: 'Media',
      targetId: mediaId,
      before: { originalName: media.originalName, url: media.url }
    })
  })
  await storage.remove(media.url)
  if (media.thumbnailUrl) await storage.remove(media.thumbnailUrl)
}

/** 批量删除媒体（逐条校验引用） */
export async function batchDeleteMedia(ids: string[], userId: string): Promise<number> {
  let deleted = 0
  for (const id of ids) {
    await deleteMedia(id, userId)
    deleted += 1
  }
  return deleted
}

/** 更新媒体文件夹/标签 */
export async function updateMedia(input: { id: string; folder?: string; tags?: string[] }, userId: string): Promise<void> {
  const media = await prisma.media.findFirst({ where: { id: input.id, deletedAt: null } })
  if (!media) throw new NotFoundError('媒体不存在')
  await prisma.$transaction(async (tx) => {
    await tx.media.update({
      where: { id: input.id },
      data: {
        folder: input.folder ?? media.folder,
        tags: input.tags ? JSON.stringify(input.tags) : media.tags
      }
    })
    await logOp(tx, { userId, action: 'media.update', targetType: 'Media', targetId: input.id })
  })
}

/** 重建指定内容的媒体引用（保存内容后调用） */
export async function refreshContentMediaReferences(contentId: string, body: string): Promise<void> {
  await prisma.$transaction((tx) => rebuildMediaReferences(tx, contentId, body))
}
