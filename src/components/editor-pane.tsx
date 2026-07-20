import { useEffect, useRef, type ComponentType } from "react"
import { useEditor, EditorContent, type Editor } from "@tiptap/react"
import StarterKit from "@tiptap/starter-kit"
import Link from "@tiptap/extension-link"
import Placeholder from "@tiptap/extension-placeholder"
import TaskList from "@tiptap/extension-task-list"
import TaskItem from "@tiptap/extension-task-item"
import Typography from "@tiptap/extension-typography"
import { Markdown } from "tiptap-markdown"
import {
  Undo2,
  Redo2,
  Bold,
  Italic,
  Strikethrough,
  Code,
  Code2,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  ListChecks,
  Quote,
  Link as LinkIcon,
  Minus,
  FileText,
} from "lucide-react"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Separator } from "@/components/ui/separator"
import { cn } from "@/lib/utils"
import { useVault } from "@/store/vault"
import { useUI } from "@/store/ui"
import { useSlashMenu } from "@/components/slash-menu"

export function EditorPane() {
  const currentPath = useVault((s) => s.currentPath)
  const dirty = useVault((s) => s.dirty)
  const setBody = useVault((s) => s.setBody)
  const save = useVault((s) => s.save)
  const ask = useUI((s) => s.ask)
  const settingRef = useRef(false)
  const saveTimer = useRef<number | null>(null)
  // The slash menu registers its key handler here; the editor consults it so
  // arrows/enter/escape are intercepted only while the menu is open.
  const slashKeyRef = useRef<((e: KeyboardEvent) => boolean) | null>(null)

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] } }),
      Link.configure({ openOnClick: false, autolink: true }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Typography,
      Placeholder.configure({ placeholder: "Start writing…  Markdown works too. Type / for commands." }),
      Markdown.configure({ html: false, transformPastedText: true }),
    ],
    editorProps: {
      attributes: {
        class: "tiptap focus:outline-none",
      },
      handleKeyDown: (_view, event) => slashKeyRef.current?.(event) ?? false,
    },
    content: "",
    onUpdate: ({ editor }) => {
      if (settingRef.current) return
      const md = editor.storage?.markdown?.getMarkdown?.()
      if (typeof md === "string") setBody(md)
    },
  })

  // Load the note's markdown into the editor when a *different* note opens.
  // Reading body from the store (not props) avoids resetting on every keystroke.
  useEffect(() => {
    if (!editor) return
    const body = useVault.getState().body
    settingRef.current = true
    editor.commands.setContent(body || "", false)
    settingRef.current = false
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPath, editor])

  const slash = useSlashMenu(editor, slashKeyRef)

  // Debounced autosave.
  useEffect(() => {
    if (!dirty) return
    if (saveTimer.current) window.clearTimeout(saveTimer.current)
    saveTimer.current = window.setTimeout(() => save(), 800)
    return () => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current)
    }
  }, [dirty, save])

  // Cmd/Ctrl-S saves now.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "s") {
        e.preventDefault()
        save()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [save])

  if (!currentPath) {
    return (
      <div className="flex h-full items-center justify-center">
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <FileText />
            </EmptyMedia>
            <EmptyTitle>No note open</EmptyTitle>
            <EmptyDescription>
              Pick a note from the sidebar, or press ⌘K to search and create.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 border-b px-3 py-1.5">
        {editor && <Toolbar editor={editor} ask={ask} />}
        <span className="shrink-0 pr-1 text-xs text-muted-foreground">
          {dirty ? "• unsaved" : "saved"}
        </span>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        <div className="mx-auto max-w-2xl px-8 py-6">
          <EditorContent editor={editor} />
        </div>
      </div>

      {slash.menu}
    </div>
  )
}

function Toolbar({
  editor,
  ask,
}: {
  editor: Editor
  ask: (o: {
    title: string
    placeholder?: string
    defaultValue?: string
    confirmText?: string
  }) => Promise<string | null>
}) {
  const setLink = async () => {
    const prev = editor.getAttributes("link").href as string | undefined
    const url = await ask({
      title: "Link URL",
      placeholder: "https://…",
      defaultValue: prev ?? "",
      confirmText: "Apply",
    })
    if (url === null) return
    if (url === "") {
      editor.chain().focus().extendMarkRange("link").unsetLink().run()
    } else {
      editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run()
    }
  }

  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-0.5">
      <TB
        onClick={() => editor.chain().focus().undo().run()}
        disabled={!editor.can().undo()}
        icon={Undo2}
        label="Undo"
      />
      <TB
        onClick={() => editor.chain().focus().redo().run()}
        disabled={!editor.can().redo()}
        icon={Redo2}
        label="Redo"
      />
      <Bar />
      <TB
        active={editor.isActive("heading", { level: 1 })}
        onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
        icon={Heading1}
        label="Heading 1"
      />
      <TB
        active={editor.isActive("heading", { level: 2 })}
        onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
        icon={Heading2}
        label="Heading 2"
      />
      <TB
        active={editor.isActive("heading", { level: 3 })}
        onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
        icon={Heading3}
        label="Heading 3"
      />
      <Bar />
      <TB
        active={editor.isActive("bold")}
        onClick={() => editor.chain().focus().toggleBold().run()}
        icon={Bold}
        label="Bold"
      />
      <TB
        active={editor.isActive("italic")}
        onClick={() => editor.chain().focus().toggleItalic().run()}
        icon={Italic}
        label="Italic"
      />
      <TB
        active={editor.isActive("strike")}
        onClick={() => editor.chain().focus().toggleStrike().run()}
        icon={Strikethrough}
        label="Strikethrough"
      />
      <TB
        active={editor.isActive("code")}
        onClick={() => editor.chain().focus().toggleCode().run()}
        icon={Code}
        label="Inline code"
      />
      <Bar />
      <TB
        active={editor.isActive("bulletList")}
        onClick={() => editor.chain().focus().toggleBulletList().run()}
        icon={List}
        label="Bullet list"
      />
      <TB
        active={editor.isActive("orderedList")}
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
        icon={ListOrdered}
        label="Numbered list"
      />
      <TB
        active={editor.isActive("taskList")}
        onClick={() => editor.chain().focus().toggleTaskList().run()}
        icon={ListChecks}
        label="Task list"
      />
      <Bar />
      <TB
        active={editor.isActive("blockquote")}
        onClick={() => editor.chain().focus().toggleBlockquote().run()}
        icon={Quote}
        label="Quote"
      />
      <TB
        active={editor.isActive("codeBlock")}
        onClick={() => editor.chain().focus().toggleCodeBlock().run()}
        icon={Code2}
        label="Code block"
      />
      <TB
        active={editor.isActive("link")}
        onClick={setLink}
        icon={LinkIcon}
        label="Link"
      />
      <TB
        onClick={() => editor.chain().focus().setHorizontalRule().run()}
        icon={Minus}
        label="Divider"
      />
    </div>
  )
}

function Bar() {
  return <Separator orientation="vertical" className="mx-1 h-5" />
}

function TB({
  icon: Icon,
  label,
  onClick,
  active,
  disabled,
}: {
  icon: ComponentType<{ className?: string }>
  label: string
  onClick: () => void
  active?: boolean
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-40",
        active && "bg-accent text-foreground",
      )}
    >
      <Icon className="size-4" />
    </button>
  )
}
