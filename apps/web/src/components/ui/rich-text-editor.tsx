'use client';
import Image from '@tiptap/extension-image';
import { TableKit } from '@tiptap/extension-table';
import { CharacterCount, Placeholder } from '@tiptap/extensions';
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Bold, Code, Heading2, Heading3, ImagePlus, Italic, Link2, List, ListOrdered, Minus, Pilcrow, Quote, Redo2, RemoveFormatting, Strikethrough, Table2, Trash2, Underline, Undo2, Unlink } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api-client';
import { cn } from '@/lib/utils';

/**
 * WYSIWYG editor that only produces HTML the API keeps (p, h2–h4, strong, em, u, s, lists, blockquote,
 * a, img, hr, code, table). Pasting from Word / Google Docs keeps that formatting; anything else is dropped.
 * Markdown shortcuts work too: "## " heading, "- " list, "> " quote, **bold**.
 */
export function RichTextEditor({ value, onChange, placeholder, lang, ariaLabel, className }: { value: string; onChange: (html: string) => void; placeholder?: string; lang?: string; ariaLabel: string; className?: string }) {
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3, 4] },
        codeBlock: false,
        link: { openOnClick: false, autolink: true, defaultProtocol: 'https', HTMLAttributes: { rel: 'noopener noreferrer nofollow', target: '_blank' } },
      }),
      Image.configure({ HTMLAttributes: { loading: 'lazy' } }),
      TableKit.configure({ table: { resizable: false } }), // column widths are not kept, so do not offer them
      Placeholder.configure({ placeholder: placeholder ?? '' }),
      CharacterCount,
    ],
    content: value || '',
    editorProps: { attributes: { class: 'rte-content', 'aria-label': ariaLabel, role: 'textbox', 'aria-multiline': 'true', ...(lang ? { lang } : {}) } },
    onUpdate: ({ editor: e }) => onChange(e.isEmpty ? '' : e.getHTML().replace(/(<p><\/p>)+$/, '')), // no trailing empty lines
  });

  if (!editor) return <div className={cn('min-h-80 rounded-xl border border-line bg-white', className)} aria-busy />;
  return (
    <div className={cn('overflow-hidden rounded-xl border border-line bg-white focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-500/20', className)}>
      <Toolbar editor={editor} />
      <EditorContent
        editor={editor}
        className={cn(
          'max-h-[70vh] min-h-80 overflow-y-auto px-5 py-4 text-[1.0625rem] leading-8 text-ink',
          '[&_.rte-content]:min-h-72 [&_.rte-content]:outline-none [&_.rte-content>*+*]:mt-4',
          '[&_h2]:mt-8 [&_h2]:text-2xl [&_h2]:font-semibold [&_h3]:mt-6 [&_h3]:text-xl [&_h3]:font-semibold [&_h4]:mt-5 [&_h4]:font-semibold',
          '[&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:mt-1 [&_li_p]:mt-0',
          '[&_blockquote]:border-l-4 [&_blockquote]:border-brand-200 [&_blockquote]:pl-4 [&_blockquote]:text-ink-muted',
          '[&_a]:font-medium [&_a]:text-brand-700 [&_a]:underline [&_img]:my-2 [&_img]:max-h-96 [&_img]:rounded-lg [&_img.ProseMirror-selectednode]:ring-2 [&_img.ProseMirror-selectednode]:ring-brand-500',
          '[&_hr]:my-6 [&_hr]:border-line [&_code]:rounded [&_code]:bg-sand-100 [&_code]:px-1 [&_code]:text-sm',
          '[&_table]:w-full [&_table]:border-collapse [&_table]:text-base [&_table]:leading-6 [&_td]:relative [&_th]:relative [&_td]:min-w-28 [&_th]:min-w-28 [&_td]:border [&_th]:border [&_td]:border-line [&_th]:border-line [&_td]:px-3 [&_th]:px-3 [&_td]:py-2 [&_th]:py-2 [&_td]:align-top [&_th]:align-top [&_th]:bg-brand-50 [&_th]:text-left [&_th]:font-semibold [&_.selectedCell]:bg-brand-100',
          '[&_p.is-editor-empty:first-child]:before:pointer-events-none [&_p.is-editor-empty:first-child]:before:float-left [&_p.is-editor-empty:first-child]:before:h-0 [&_p.is-editor-empty:first-child]:before:text-ink-muted/60 [&_p.is-editor-empty:first-child]:before:content-[attr(data-placeholder)]',
        )}
      />
      <Footer editor={editor} />
    </div>
  );
}

function Toolbar({ editor }: { editor: Editor }) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      h2: e.isActive('heading', { level: 2 }), h3: e.isActive('heading', { level: 3 }), p: e.isActive('paragraph'),
      bold: e.isActive('bold'), italic: e.isActive('italic'), underline: e.isActive('underline'), strike: e.isActive('strike'), code: e.isActive('code'),
      bullet: e.isActive('bulletList'), ordered: e.isActive('orderedList'), quote: e.isActive('blockquote'), link: e.isActive('link'),
      href: (e.getAttributes('link').href as string | undefined) ?? '',
      table: e.isActive('table'), headerRow: hasHeaderRow(e), canDeleteRow: e.can().deleteRow(), canDeleteColumn: e.can().deleteColumn(),
      canUndo: e.can().undo(), canRedo: e.can().redo(),
    }),
  });
  const [linkOpen, setLinkOpen] = React.useState(false);
  const [url, setUrl] = React.useState('');
  const [uploading, setUploading] = React.useState(false);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const c = () => editor.chain().focus();

  const applyLink = () => {
    const href = url.trim();
    if (!href) c().extendMarkRange('link').unsetLink().run();
    else c().extendMarkRange('link').setLink({ href: /^(https?:|mailto:)/i.test(href) ? href : `https://${href}` }).run();
    setLinkOpen(false);
  };
  const uploadImage = async (file?: File) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return toast.error('The image is larger than 5 MB');
    setUploading(true);
    try {
      const m = await api.media.upload(file, file.name);
      c().setImage({ src: m.url, alt: file.name.replace(/\.[a-z]+$/i, '').replace(/[-_]+/g, ' ') }).run();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="sticky top-0 z-10 border-b border-line bg-sand-50/95 backdrop-blur">
      <div className="flex flex-wrap items-center gap-px p-1" role="toolbar" aria-label="Formatting">
        <Btn label="Paragraph" active={s.p && !s.quote} onClick={() => c().setParagraph().run()}><Pilcrow /></Btn>
        <Btn label="Heading" active={s.h2} onClick={() => c().toggleHeading({ level: 2 }).run()}><Heading2 /></Btn>
        <Btn label="Sub-heading" active={s.h3} onClick={() => c().toggleHeading({ level: 3 }).run()}><Heading3 /></Btn>
        <Sep />
        <Btn label="Bold (Ctrl+B)" active={s.bold} onClick={() => c().toggleBold().run()}><Bold /></Btn>
        <Btn label="Italic (Ctrl+I)" active={s.italic} onClick={() => c().toggleItalic().run()}><Italic /></Btn>
        <Btn label="Underline (Ctrl+U)" active={s.underline} onClick={() => c().toggleUnderline().run()}><Underline /></Btn>
        <Btn label="Strikethrough" active={s.strike} onClick={() => c().toggleStrike().run()}><Strikethrough /></Btn>
        <Btn label="Inline code" active={s.code} onClick={() => c().toggleCode().run()}><Code /></Btn>
        <Sep />
        <Btn label="Bulleted list" active={s.bullet} onClick={() => c().toggleBulletList().run()}><List /></Btn>
        <Btn label="Numbered list" active={s.ordered} onClick={() => c().toggleOrderedList().run()}><ListOrdered /></Btn>
        <Btn label="Quote" active={s.quote} onClick={() => c().toggleBlockquote().run()}><Quote /></Btn>
        <Btn label="Divider" onClick={() => c().setHorizontalRule().run()}><Minus /></Btn>
        <Sep />
        <Btn label={s.link ? 'Edit link' : 'Add link (select text first)'} active={s.link || linkOpen} onClick={() => { setUrl(s.href); setLinkOpen((o) => !o); }}><Link2 /></Btn>
        {s.link && <Btn label="Remove link" onClick={() => c().extendMarkRange('link').unsetLink().run()}><Unlink /></Btn>}
        <Btn label={uploading ? 'Uploading image…' : 'Insert image'} disabled={uploading} onClick={() => fileRef.current?.click()}><ImagePlus /></Btn>
        <Btn label={s.table ? 'Table (use the options below)' : 'Insert table'} active={s.table} onClick={() => { if (!s.table) c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(); }}><Table2 /></Btn>
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1} onChange={(e) => uploadImage(e.target.files?.[0])} />
        <Sep />
        <Btn label="Clear formatting" onClick={() => c().unsetAllMarks().clearNodes().run()}><RemoveFormatting /></Btn>
        <Sep />
        <span className="flex">
          <Btn label="Undo (Ctrl+Z)" disabled={!s.canUndo} onClick={() => c().undo().run()}><Undo2 /></Btn>
          <Btn label="Redo (Ctrl+Shift+Z)" disabled={!s.canRedo} onClick={() => c().redo().run()}><Redo2 /></Btn>
        </span>
      </div>
      {linkOpen && (
        <div className="flex flex-wrap items-center gap-2 border-t border-line px-2 py-2">
          <input
            autoFocus
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); applyLink(); } if (e.key === 'Escape') setLinkOpen(false); }}
            placeholder="https://example.com"
            aria-label="Link address"
            className="h-9 min-w-0 flex-1 rounded-md border border-line bg-white px-3 text-sm outline-none focus:border-brand-500"
          />
          <button type="button" onClick={applyLink} className="h-9 rounded-md bg-brand-600 px-3 text-sm font-medium text-white hover:bg-brand-700">Apply</button>
          <button type="button" onClick={() => setLinkOpen(false)} className="h-9 rounded-md px-3 text-sm text-ink-muted hover:bg-sand-100">Cancel</button>
        </div>
      )}
      {s.table && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line px-2 py-1.5 text-sm" role="toolbar" aria-label="Table options">
          <span className="flex items-center gap-1">
            <span className="text-ink-muted">Row:</span>
            <TextBtn label="Add row above" onClick={() => c().addRowBefore().run()}>+ Above</TextBtn>
            <TextBtn label="Add row below" onClick={() => c().addRowAfter().run()}>+ Below</TextBtn>
            <TextBtn label="Delete row" disabled={!s.canDeleteRow} onClick={() => c().deleteRow().run()}>Delete</TextBtn>
          </span>
          <span className="flex items-center gap-1">
            <span className="text-ink-muted">Column:</span>
            <TextBtn label="Add column left" onClick={() => c().addColumnBefore().run()}>+ Left</TextBtn>
            <TextBtn label="Add column right" onClick={() => c().addColumnAfter().run()}>+ Right</TextBtn>
            <TextBtn label="Delete column" disabled={!s.canDeleteColumn} onClick={() => c().deleteColumn().run()}>Delete</TextBtn>
          </span>
          <label className="flex items-center gap-1.5">
            <input type="checkbox" className="size-4 accent-brand-600" checked={s.headerRow} onChange={() => c().toggleHeaderRow().run()} />
            First row is a heading
          </label>
          <TextBtn label="Delete table" danger onClick={() => c().deleteTable().run()}><Trash2 className="size-3.5" aria-hidden /> Delete table</TextBtn>
        </div>
      )}
    </div>
  );
}

/** True when every cell in the first row of the table around the cursor is a heading cell. */
function hasHeaderRow(editor: Editor) {
  const { $from } = editor.state.selection;
  for (let d = $from.depth; d > 0; d--) {
    const node = $from.node(d);
    if (node.type.name === 'table') return !!node.firstChild?.children.every((cell) => cell.type.name === 'tableHeader');
  }
  return false;
}

function Footer({ editor }: { editor: Editor }) {
  const words = useEditorState({ editor, selector: ({ editor: e }) => (e.storage.characterCount as { words: () => number }).words() });
  return (
    <div className="flex items-center justify-between border-t border-line bg-sand-50 px-4 py-1.5 text-xs text-ink-muted">
      <span>Tip: paste from Word or Google Docs; type “## ” for a heading, “- ” for a list.</span>
      <span className="tabular-nums">{words} words · ~{Math.max(1, Math.round(words / 220))} min read</span>
    </div>
  );
}

function Btn({ label, active, disabled, onClick, children }: { label: string; active?: boolean; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()} // keep the text selection
      onClick={onClick}
      className={cn('grid size-[30px] place-items-center rounded-md text-ink transition [&_svg]:size-4', active ? 'bg-brand-600 text-white' : 'hover:bg-sand-100', disabled && 'cursor-not-allowed opacity-40 hover:bg-transparent')}
    >
      {children}
    </button>
  );
}

function TextBtn({ label, danger, disabled, onClick, children }: { label: string; danger?: boolean; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()} // keep the cursor in the table
      onClick={onClick}
      className={cn('inline-flex h-8 items-center gap-1 rounded-md px-2 font-medium transition', danger ? 'text-danger hover:bg-danger/10' : 'text-ink hover:bg-sand-100', disabled && 'cursor-not-allowed opacity-40 hover:bg-transparent')}
    >
      {children}
    </button>
  );
}

const Sep = () => <span className="mx-0.5 h-5 w-px bg-line" aria-hidden />;
