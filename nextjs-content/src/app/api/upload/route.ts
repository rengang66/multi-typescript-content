import { NextResponse, type NextRequest } from 'next/server'
import sharp from 'sharp'
import { requirePermission } from '@/lib/rbac'
import { AppError, fail } from '@/lib/errors'
import { verifyUpload } from '@/lib/file-guard'
import { getConfig } from '@/lib/config'
import { createMedia } from '@/server/services/media.service'
import { logger } from '@/lib/logger'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * 上传接口：鉴权 → 大小/MIME/magic number 校验 → 图片重编码 → 落盘写库
 */
export async function POST(req: NextRequest) {
  try {
    const user = await requirePermission('media:manage')
    const form = await req.formData()
    const file = form.get('file')
    if (!(file instanceof File)) {
      return NextResponse.json({ code: 'VALIDATION_ERROR', message: '缺少文件字段 file' }, { status: 400 })
    }

    const buffer = Buffer.from(await file.arrayBuffer())
    const limits = {
      image: await getConfig<number>('upload.imageMaxSizeMb'),
      video: await getConfig<number>('upload.videoMaxSizeMb'),
      doc: await getConfig<number>('upload.docMaxSizeMb')
    }
    const verified = verifyUpload(buffer, file.name, limits)

    let finalBuffer = buffer
    let width: number | undefined
    let height: number | undefined
    if (verified.kind === 'image') {
      const pipeline = sharp(buffer).rotate()
      const meta = await pipeline.metadata()
      width = meta.width
      height = meta.height
      // 重编码防伪装文件，同时限制最大边 2400px
      finalBuffer = await sharp(buffer)
        .rotate()
        .resize({ width: 2400, height: 2400, fit: 'inside', withoutEnlargement: true })
        .toBuffer()
    }

    const media = await createMedia(
      {
        buffer: finalBuffer,
        originalName: file.name,
        mime: verified.mime,
        ext: verified.ext,
        width,
        height
      },
      user.id
    )

    return NextResponse.json({
      ok: true,
      data: { id: media.id, url: media.url, mimeType: media.mimeType, size: media.size }
    })
  } catch (error) {
    if (error instanceof AppError) {
      return NextResponse.json({ code: error.code, message: error.message }, { status: error.status })
    }
    logger.error({ err: error }, 'upload failed')
    const result = fail(error)
    return NextResponse.json(result, { status: 500 })
  }
}
