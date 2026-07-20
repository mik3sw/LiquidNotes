import { useEffect, useMemo, useRef, useState } from "react"
import type { MutableRefObject } from "react"
import type { Editor } from "@tiptap/react"
import type { LucideIcon } from "lucide-react"
import {
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  ListChecks,
  Quote,
  Code2,
  Minus,
} from "lucide-react"
import { cn } from "@/lib/utils"

interface SlashCommand {
  title: string
  keywords: string
  icon: LucideIcon
  /** Runs against the editor after the "/query" text has been removed. */
  run: (editor: Editor) => void
}

const COMMANDS: SlashCommand[] = [
  {
    title: "Heading 1",
    keywords: "h1 title big",
    icon: Heading1,
    run: (e) => e.chain().focus().toggleHeading({ level: 1 }).run(),
  },
  {
    title: "Heading 2",
    keywords: "h2 subtitle",
    icon: Heading2,
    run: (e) => e.chain().focus().toggleHeading({ level: 2 }).run(),
  },
  {
    title: "Heading 3",
    keywords: "h3 subheading",
    icon: Heading3,
    run: (e) => e.chain().focus().toggleHeading({ level: 3 }).run(),
  },
  {
    title: "Bullet list",
    keywords: "ul unordered bullets",
    icon: List,
    run: (e) => e.chain().focus().toggleBulletList().run(),
  },
  {
    title: "Numbered list",
    keywords: "ol ordered numbers",
    icon: ListOrdered,
    run: (e) => e.chain().focus().toggleOrderedList().run(),
  },
  {
    title: "To-do list",
    keywords: "todo task checkbox check",
    icon: ListChecks,
    run: (e) => e.chain().focus().toggleTaskList().run(),
  },
  {
    title: "Quote",
    keywords: "blockquote citation",
    icon: Quote,
    run: (e) => e.chain().focus().toggleBlockquote().run(),
  },
  {
    title: "Code block",
    keywords: "code pre fenced",
    icon: Code2,
    run: (e) => e.chain().focus().toggleCodeBlock().run(),
  },
  {
    title: "Divider",
    keywords: "hr rule separator line",
    icon: Minus,
    run: (e) => e.chain().focus().setHorizontalRule().run(),
  },
]

interface MenuState {
  open: boolean
  query: string
  from: number
  to: number
  top: number
  left: number
}

const CLOSED: MenuState = {
  open: false,
  query: "",
  from: 0,
  to: 0,
  top: 0,
  left: 0,
}

/** A dependency-free slash-command menu for the TipTap editor. Detects a
 *  "/query" typed at the start of a line (or after whitespace), positions a
 *  floating list at the caret, and runs the picked command. Keyboard handling
 *  is delegated through `keyRef`, which the editor's `handleKeyDown` consults so
 *  arrows/enter/escape are intercepted only while the menu is open. */
export function useSlashMenu(
  editor: Editor | null,
  keyRef: MutableRefObject<((e: KeyboardEvent) => boolean) | null>,
) {
  const [state, setState] = useState<MenuState>(CLOSED)
  const indexRef = useRef(0)
  const [index, setIndex] = useState(0)

  const items = useMemo(() => {
    const q = state.query.trim().toLowerCase()
    if (!q) return COMMANDS
    return COMMANDS.filter((c) =>
      `${c.title} ${c.keywords}`.toLowerCase().includes(q),
    )
  }, [state.query])

  const close = () => setState(CLOSED)

  const runItem = (cmd: SlashCommand | undefined) => {
    if (!editor || !cmd) return
    editor.chain().focus().deleteRange({ from: state.from, to: state.to }).run()
    cmd.run(editor)
    close()
  }

  // Detect the trigger on every content/selection change.
  useEffect(() => {
    if (!editor) return
    const detect = () => {
      const { selection } = editor.state
      const { $from, empty } = selection
      if (!empty) return close()
      const before = $from.parent.textBetween(
        0,
        $from.parentOffset,
        "\n",
        "￼",
      )
      const match = /(?:^|\s)\/([a-zA-Z0-9]*)$/.exec(before)
      if (!match) return close()
      const query = match[1]
      const to = $from.pos
      const from = to - query.length - 1
      const coords = editor.view.coordsAtPos(from)
      setIndex(0)
      indexRef.current = 0
      setState({ open: true, query, from, to, top: coords.bottom, left: coords.left })
    }
    editor.on("update", detect)
    editor.on("selectionUpdate", detect)
    return () => {
      editor.off("update", detect)
      editor.off("selectionUpdate", detect)
    }
  }, [editor])

  // Keep keyRef pointed at a handler that reflects the latest state.
  useEffect(() => {
    if (!state.open || items.length === 0) {
      keyRef.current = null
      return
    }
    keyRef.current = (e: KeyboardEvent) => {
      if (e.key === "ArrowDown") {
        const next = (indexRef.current + 1) % items.length
        indexRef.current = next
        setIndex(next)
        return true
      }
      if (e.key === "ArrowUp") {
        const next = (indexRef.current - 1 + items.length) % items.length
        indexRef.current = next
        setIndex(next)
        return true
      }
      if (e.key === "Enter") {
        runItem(items[indexRef.current])
        return true
      }
      if (e.key === "Escape") {
        close()
        return true
      }
      return false
    }
    return () => {
      keyRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.open, items, state.from, state.to])

  // Close an open-but-empty menu so plain "/text" typing isn't trapped.
  useEffect(() => {
    if (state.open && items.length === 0) close()
  }, [state.open, items.length])

  const menu =
    state.open && items.length > 0 ? (
      <div
        className="fixed z-50 max-h-72 w-56 overflow-y-auto rounded-lg border bg-popover p-1 text-popover-foreground shadow-md"
        style={{ top: state.top + 4, left: state.left }}
      >
        {items.map((cmd, i) => {
          const Icon = cmd.icon
          return (
            <button
              key={cmd.title}
              type="button"
              // Keep editor focus; click shouldn't blur the selection.
              onMouseDown={(e) => {
                e.preventDefault()
                runItem(cmd)
              }}
              onMouseEnter={() => {
                indexRef.current = i
                setIndex(i)
              }}
              className={cn(
                "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm",
                i === index
                  ? "bg-accent text-accent-foreground"
                  : "text-foreground",
              )}
            >
              <Icon className="size-4 text-muted-foreground" />
              {cmd.title}
            </button>
          )
        })}
      </div>
    ) : null

  return { menu }
}
