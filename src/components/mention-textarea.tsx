import { useEffect, useMemo, useRef, useState } from "react"
import { FileText, SquareKanban, SquareCheck, Calendar } from "lucide-react"
import { cn } from "@/lib/utils"
import { mentionLink } from "@/components/markdown"
import { useVault } from "@/store/vault"
import { useBoards } from "@/store/boards"
import { useEvents } from "@/store/events"
import { formatDateLong, formatTime } from "@/lib/datetime"
import type { MentionKind } from "@/store/ui"
import type { TreeNode } from "@/lib/api"

interface MentionItem {
  kind: MentionKind
  /** Vault path for notes, id for boards/tasks/events. */
  ref: string
  title: string
  subtitle: string
}

const ICON: Record<MentionKind, typeof FileText> = {
  note: FileText,
  board: SquareKanban,
  task: SquareCheck,
  event: Calendar,
}

/** Depth-first flatten of the vault tree into mentionable notes. */
function flattenNotes(nodes: TreeNode[]): MentionItem[] {
  const out: MentionItem[] = []
  const walk = (ns: TreeNode[]) => {
    for (const n of ns) {
      if (n.kind === "note")
        out.push({
          kind: "note",
          ref: n.path,
          title: n.title || n.name,
          subtitle: n.path,
        })
      else walk(n.children)
    }
  }
  walk(nodes)
  return out
}

/**
 * A textarea that supports "@" mentions of notes, boards, tasks and calendar
 * events. Typing `@` then a query shows a picker; choosing an item inserts a
 * `[Title](kind:ref)` link that renders as a clickable preview in Markdown.
 */
export function MentionTextarea({
  value,
  onChange,
  placeholder,
  rows = 4,
  className,
}: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  rows?: number
  className?: string
}) {
  const tree = useVault((s) => s.tree)
  const boards = useBoards((s) => s.data.boards)
  const tasks = useBoards((s) => s.data.tasks)
  const events = useEvents((s) => s.data.events)
  const ref = useRef<HTMLTextAreaElement>(null)

  const items = useMemo<MentionItem[]>(() => {
    const noteItems = flattenNotes(tree)
    const boardItems: MentionItem[] = boards.map((b) => ({
      kind: "board",
      ref: b.id,
      title: b.name,
      subtitle: "Board",
    }))
    const taskItems: MentionItem[] = tasks.map((t) => {
      const board = boards.find((b) => b.id === t.board_id)
      const column = board?.columns.find((c) => c.id === t.column_id)
      return {
        kind: "task",
        ref: t.id,
        title: t.title || "Untitled task",
        subtitle: [board?.name, column?.name].filter(Boolean).join(" · ") || "Task",
      }
    })
    const eventItems: MentionItem[] = events.map((e) => ({
      kind: "event",
      ref: e.id,
      title: e.title || "Untitled event",
      subtitle: e.all_day
        ? formatDateLong(e.start)
        : `${formatDateLong(e.start)} · ${formatTime(e.start)}`,
    }))
    return [...noteItems, ...boardItems, ...taskItems, ...eventItems]
  }, [tree, boards, tasks, events])

  // Active mention: index of the triggering "@" and the typed query, or null.
  const [mention, setMention] = useState<{ start: number; query: string } | null>(
    null,
  )
  const [active, setActive] = useState(0)
  const caretRef = useRef<number | null>(null)

  const matches = useMemo(() => {
    if (!mention) return []
    const q = mention.query.toLowerCase()
    const list = q
      ? items.filter(
          (n) =>
            n.title.toLowerCase().includes(q) ||
            n.subtitle.toLowerCase().includes(q),
        )
      : items
    return list.slice(0, 8)
  }, [mention, items])

  // Restore caret position after a programmatic value change.
  useEffect(() => {
    if (caretRef.current != null && ref.current) {
      ref.current.selectionStart = ref.current.selectionEnd = caretRef.current
      caretRef.current = null
    }
  })

  /** Recompute the active mention from the text before the caret. */
  const detect = (text: string, caret: number) => {
    const before = text.slice(0, caret)
    const at = before.lastIndexOf("@")
    if (at === -1) return setMention(null)
    const prev = at > 0 ? before[at - 1] : " "
    if (!/\s/.test(prev) && at !== 0) return setMention(null)
    const query = before.slice(at + 1)
    if (/\s/.test(query)) return setMention(null)
    setMention({ start: at, query })
    setActive(0)
  }

  const pick = (item: MentionItem) => {
    if (!mention || !ref.current) return
    const caret = ref.current.selectionStart
    const before = value.slice(0, mention.start)
    const after = value.slice(caret)
    const insert = mentionLink(item.kind, item.ref, item.title) + " "
    caretRef.current = before.length + insert.length
    onChange(before + insert + after)
    setMention(null)
  }

  return (
    <div className="relative">
      <textarea
        ref={ref}
        value={value}
        rows={rows}
        placeholder={placeholder}
        onChange={(e) => {
          onChange(e.target.value)
          detect(e.target.value, e.target.selectionStart)
        }}
        onKeyDown={(e) => {
          if (!mention || matches.length === 0) return
          if (e.key === "ArrowDown") {
            e.preventDefault()
            setActive((i) => (i + 1) % matches.length)
          } else if (e.key === "ArrowUp") {
            e.preventDefault()
            setActive((i) => (i - 1 + matches.length) % matches.length)
          } else if (e.key === "Enter" || e.key === "Tab") {
            e.preventDefault()
            pick(matches[active])
          } else if (e.key === "Escape") {
            e.preventDefault()
            setMention(null)
          }
        }}
        onBlur={() => setTimeout(() => setMention(null), 120)}
        className={cn(
          "min-h-16 w-full resize-y rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
          className,
        )}
      />
      {mention && matches.length > 0 && (
        <ul className="absolute left-0 right-0 top-full z-50 mt-1 max-h-56 overflow-auto rounded-md border bg-popover p-1 shadow-md">
          {matches.map((n, i) => {
            const Icon = ICON[n.kind]
            return (
              <li key={`${n.kind}:${n.ref}`}>
                <button
                  type="button"
                  // Use onMouseDown so it fires before the textarea blur.
                  onMouseDown={(e) => {
                    e.preventDefault()
                    pick(n)
                  }}
                  onMouseEnter={() => setActive(i)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm",
                    i === active ? "bg-accent" : "hover:bg-accent/50",
                  )}
                >
                  <Icon className="size-3.5 shrink-0 text-muted-foreground" />
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate">{n.title}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {n.subtitle}
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
