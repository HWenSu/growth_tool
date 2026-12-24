import { useId, useState } from 'react';
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Bold, Heading, Italic, List, ListOrdered, TextQuote, type LucideIcon } from 'lucide-react';

interface Props {
  label: string;
  value: string;
  onSave: (html: string) => Promise<void>;
}

/**
 * 富文字備註，邊打邊存。
 * 內容一律經過編輯器的格式白名單，貼上或匯入的 script 等標籤會被丟掉。
 */
export function RichText({ label, value, onSave }: Props) {
  const labelId = useId();
  const [error, setError] = useState('');
  const editor = useEditor({
    extensions: [StarterKit.configure({ heading: { levels: [3] }, link: { openOnClick: false } })],
    content: value,
    editorProps: { attributes: { role: 'textbox', 'aria-multiline': 'true', 'aria-labelledby': labelId } },
    onUpdate: ({ editor }) => {
      onSave(editor.isEmpty ? '' : editor.getHTML()).then(
        () => setError(''),
        (e: Error) => setError(e.message),
      );
    },
  });

  return (
    <div>
      <p id={labelId} className="text-sm">
        {label}
      </p>
      <div className="mt-2 rounded-lg border border-line-strong bg-raised focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent">
        {editor && <Toolbar editor={editor} />}
        <EditorContent editor={editor} className="rich-text" />
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
    </div>
  );
}

function Toolbar({ editor }: { editor: Editor }) {
  const active = useEditorState({
    editor,
    selector: ({ editor }) => ({
      bold: editor.isActive('bold'),
      italic: editor.isActive('italic'),
      heading: editor.isActive('heading'),
      bulletList: editor.isActive('bulletList'),
      orderedList: editor.isActive('orderedList'),
      blockquote: editor.isActive('blockquote'),
    }),
  });
  const tools: { name: keyof typeof active; label: string; icon: LucideIcon; run: () => void }[] = [
    { name: 'bold', label: '粗體', icon: Bold, run: () => editor.chain().focus().toggleBold().run() },
    { name: 'italic', label: '斜體', icon: Italic, run: () => editor.chain().focus().toggleItalic().run() },
    { name: 'heading', label: '小標題', icon: Heading, run: () => editor.chain().focus().toggleHeading({ level: 3 }).run() },
    { name: 'bulletList', label: '項目清單', icon: List, run: () => editor.chain().focus().toggleBulletList().run() },
    { name: 'orderedList', label: '編號清單', icon: ListOrdered, run: () => editor.chain().focus().toggleOrderedList().run() },
    { name: 'blockquote', label: '引用', icon: TextQuote, run: () => editor.chain().focus().toggleBlockquote().run() },
  ];
  return (
    <div role="group" aria-label="文字格式" className="flex border-b border-line">
      {tools.map((tool) => (
        <button
          key={tool.name}
          type="button"
          aria-label={tool.label}
          aria-pressed={active[tool.name]}
          onMouseDown={(e) => e.preventDefault()} // 保留文字選取範圍
          onClick={tool.run}
          className={`flex size-11 items-center justify-center ${active[tool.name] ? 'text-accent' : 'text-muted hover:text-text'}`}
        >
          <tool.icon size={18} aria-hidden />
        </button>
      ))}
    </div>
  );
}
