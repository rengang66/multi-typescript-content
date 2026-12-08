import { useEffect } from 'react';
import { Button, Space, Tooltip } from 'antd';
import {
  BoldOutlined,
  ItalicOutlined,
  OrderedListOutlined,
  PictureOutlined,
  UnorderedListOutlined,
  LinkOutlined,
} from '@ant-design/icons';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import Link from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';

interface RichEditorProps {
  value?: string;
  onChange?: (html: string) => void;
  placeholder?: string;
}

/**
 * 富文本编辑器（Tiptap）：输出 HTML，图片通过 URL 插入并带 data-media-id 可选。
 * @param props 值与变更回调
 */
export default function RichEditor({ value, onChange, placeholder }: RichEditorProps): React.ReactElement {
  const editor = useEditor({
    extensions: [
      StarterKit,
      Image.configure({ inline: false, allowBase64: false }),
      Link.configure({ openOnClick: false, autolink: true }),
      Placeholder.configure({ placeholder: placeholder ?? '' }),
    ],
    content: value ?? '',
    onUpdate: ({ editor: instance }) => onChange?.(instance.getHTML()),
  });

  useEffect(() => {
    if (editor && value !== undefined && value !== editor.getHTML()) {
      editor.commands.setContent(value || '', false);
    }
  }, [editor, value]);

  if (!editor) return <div className="rich-editor" />;

  return (
    <div className="rich-editor">
      <div className="toolbar">
        <Space size={4} wrap>
          <Tooltip title="加粗">
            <Button
              size="small"
              type={editor.isActive('bold') ? 'primary' : 'default'}
              icon={<BoldOutlined />}
              onClick={() => editor.chain().focus().toggleBold().run()}
            />
          </Tooltip>
          <Tooltip title="斜体">
            <Button
              size="small"
              type={editor.isActive('italic') ? 'primary' : 'default'}
              icon={<ItalicOutlined />}
              onClick={() => editor.chain().focus().toggleItalic().run()}
            />
          </Tooltip>
          <Button
            size="small"
            type={editor.isActive('heading', { level: 2 }) ? 'primary' : 'default'}
            onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
          >
            H2
          </Button>
          <Tooltip title="无序列表">
            <Button
              size="small"
              type={editor.isActive('bulletList') ? 'primary' : 'default'}
              icon={<UnorderedListOutlined />}
              onClick={() => editor.chain().focus().toggleBulletList().run()}
            />
          </Tooltip>
          <Tooltip title="有序列表">
            <Button
              size="small"
              type={editor.isActive('orderedList') ? 'primary' : 'default'}
              icon={<OrderedListOutlined />}
              onClick={() => editor.chain().focus().toggleOrderedList().run()}
            />
          </Tooltip>
          <Tooltip title="插入图片 URL">
            <Button
              size="small"
              icon={<PictureOutlined />}
              onClick={() => {
                const url = window.prompt('图片 URL');
                if (url) editor.chain().focus().setImage({ src: url }).run();
              }}
            />
          </Tooltip>
          <Tooltip title="插入链接">
            <Button
              size="small"
              icon={<LinkOutlined />}
              onClick={() => {
                const url = window.prompt('链接 URL');
                if (url) editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
              }}
            />
          </Tooltip>
        </Space>
      </div>
      <EditorContent editor={editor} />
    </div>
  );
}
