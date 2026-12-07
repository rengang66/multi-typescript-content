'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Image from '@tiptap/extension-image'
import Link from '@tiptap/extension-link'
import Placeholder from '@tiptap/extension-placeholder'
import Table from '@tiptap/extension-table'
import TableRow from '@tiptap/extension-table-row'
import TableCell from '@tiptap/extension-table-cell'
import TableHeader from '@tiptap/extension-table-header'
import TextAlign from '@tiptap/extension-text-align'
import Underline from '@tiptap/extension-underline'
import { Button } from '@/components/ui/button'

export interface TiptapEditorProps {
  value: string
  onChange: (html: string) => void
  placeholder?: string
}

/** 上传接口返回结构 */
interface UploadResponse {
  ok?: boolean
  data?: { id: string; url: string }
  message?: string
}

/** 工具栏按钮 */
function ToolbarButton({
  active,
  disabled,
  title,
  onClick,
  children
}: {
  active?: boolean
  disabled?: boolean
  title: string
  onClick: () => void
  children: ReactNode
}) {
  return (
    <Button
      type="button"
      variant={active ? 'secondary' : 'ghost'}
      size="sm"
      title={title}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
    >
      {children}
    </Button>
  )
}

/** TipTap 富文本编辑器：受控 value/onChange + 图片上传 */
export function TiptapEditor({ value, onChange, placeholder = '开始撰写正文…' }: TiptapEditorProps) {
  const onChangeRef = useRef(onChange)
  const fileRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    onChangeRef.current = onChange
  }, [onChange])

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3, 4] } }),
      Underline,
      Link.configure({ openOnClick: false, autolink: true }),
      Image,
      Table.configure({ resizable: true }),
      TableRow,
      TableHeader,
      TableCell,
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Placeholder.configure({ placeholder })
    ],
    content: value,
    editorProps: {
      attributes: {
        class:
          'min-h-[280px] w-full px-3 py-2 text-sm leading-6 focus:outline-none [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_blockquote]:border-l-2 [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground [&_h1]:text-xl [&_h1]:font-semibold [&_h2]:text-lg [&_h2]:font-semibold [&_h3]:text-base [&_h3]:font-semibold [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:p-1 [&_th]:border [&_th]:p-1 [&_img]:max-w-full [&_a]:text-primary [&_a]:underline'
      }
    },
    onUpdate: ({ editor: instance }) => onChangeRef.current(instance.getHTML())
  })

  // 外部 value 变化时同步到编辑器，避免输入过程中循环 setContent 造成光标跳动
  useEffect(() => {
    if (!editor) return
    if (value === editor.getHTML()) return
    editor.commands.setContent(value || '', false)
  }, [editor, value])

  /** 上传图片并插入正文 */
  async function handleImageUpload(file: File) {
    if (!editor) return
    setUploading(true)
    setError('')
    try {
      const form = new FormData()
      form.append('file', file)
      const response = await fetch('/api/upload', { method: 'POST', body: form })
      const json = (await response.json()) as UploadResponse
      const data = json.data
      if (!response.ok || !json.ok || !data) {
        setError(json.message ?? '图片上传失败')
        return
      }
      editor
        .chain()
        .focus()
        .insertContent({ type: 'image', attrs: { src: data.url, 'data-media-id': data.id } })
        .run()
    } catch {
      setError('图片上传失败，请稍后重试')
    } finally {
      setUploading(false)
    }
  }

  /** 设置链接：空值表示取消链接 */
  function handleLink() {
    if (!editor) return
    const previous = editor.getAttributes('link') as { href?: string }
    const input = window.prompt('请输入链接地址（留空可取消链接）', previous.href ?? 'https://')
    if (input === null) return
    const href = input.trim()
    if (!href) {
      editor.chain().focus().unsetLink().run()
      return
    }
    editor.chain().focus().extendMarkRange('link').setLink({ href }).run()
  }

  if (!editor) {
    return (
      <div className="flex min-h-[320px] items-center justify-center rounded-md border bg-muted/20 text-sm text-muted-foreground">
        编辑器加载中…
      </div>
    )
  }

  return (
    <div className="rounded-md border">
      <div className="flex flex-wrap items-center gap-1 border-b bg-muted/30 p-1">
        <ToolbarButton
          title="加粗"
          active={editor.isActive('bold')}
          onClick={() => editor.chain().focus().toggleBold().run()}
        >
          <strong>B</strong>
        </ToolbarButton>
        <ToolbarButton
          title="斜体"
          active={editor.isActive('italic')}
          onClick={() => editor.chain().focus().toggleItalic().run()}
        >
          <em>I</em>
        </ToolbarButton>
        <ToolbarButton
          title="下划线"
          active={editor.isActive('underline')}
          onClick={() => editor.chain().focus().toggleUnderline().run()}
        >
          <span className="underline">U</span>
        </ToolbarButton>
        <ToolbarButton
          title="标题 2"
          active={editor.isActive('heading', { level: 2 })}
          onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
        >
          H2
        </ToolbarButton>
        <ToolbarButton
          title="标题 3"
          active={editor.isActive('heading', { level: 3 })}
          onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
        >
          H3
        </ToolbarButton>
        <ToolbarButton
          title="无序列表"
          active={editor.isActive('bulletList')}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
        >
          列表
        </ToolbarButton>
        <ToolbarButton
          title="引用"
          active={editor.isActive('blockquote')}
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
        >
          引用
        </ToolbarButton>
        <ToolbarButton title="链接" active={editor.isActive('link')} onClick={handleLink}>
          链接
        </ToolbarButton>
        <ToolbarButton
          title="插入表格"
          onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
        >
          表格
        </ToolbarButton>
        <ToolbarButton
          title="上传图片"
          disabled={uploading}
          onClick={() => fileRef.current?.click()}
        >
          {uploading ? '上传中…' : '图片'}
        </ToolbarButton>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file) void handleImageUpload(file)
          }}
        />
      </div>

      <EditorContent
        editor={editor}
        className="[&_.ProseMirror_p.is-editor-empty:first-child::before]:pointer-events-none [&_.ProseMirror_p.is-editor-empty:first-child::before]:float-left [&_.ProseMirror_p.is-editor-empty:first-child::before]:h-0 [&_.ProseMirror_p.is-editor-empty:first-child::before]:text-muted-foreground [&_.ProseMirror_p.is-editor-empty:first-child::before]:content-[attr(data-placeholder)]"
      />

      {error && <p className="border-t px-3 py-2 text-xs text-destructive">{error}</p>}
    </div>
  )
}
