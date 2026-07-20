import { useEffect, useState } from "react"
import {
  FileText,
  SquareKanban,
  SquareCheck,
  Square,
  Calendar,
  MapPin,
  Clock,
} from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Badge } from "@/components/ui/badge"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Markdown } from "@/components/markdown"
import * as api from "@/lib/api"
import type { Note } from "@/lib/api"
import { formatDateLong, formatTime } from "@/lib/datetime"
import { useUI } from "@/store/ui"
import { useBoards } from "@/store/boards"
import { useEvents } from "@/store/events"

/**
 * Read-only preview of whatever an `@`-mention points at — a note, board, task
 * or calendar event. A single dialog driven by the UI store's `preview` target;
 * clicking a mention inside it simply swaps the shown target.
 */
export function MentionPreviewDialog() {
  const preview = useUI((s) => s.preview)
  const close = useUI((s) => s.closePreview)

  return (
    <Dialog open={preview !== null} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-w-2xl sm:max-w-2xl">
        {preview?.kind === "note" && <NotePreview path={preview.ref} />}
        {preview?.kind === "board" && <BoardPreview id={preview.ref} />}
        {preview?.kind === "task" && <TaskPreview id={preview.ref} />}
        {preview?.kind === "event" && <EventPreview id={preview.ref} />}
      </DialogContent>
    </Dialog>
  )
}

function Missing({ what }: { what: string }) {
  return (
    <>
      <DialogHeader>
        <DialogTitle>Not found</DialogTitle>
      </DialogHeader>
      <p className="text-sm text-muted-foreground">
        This {what} no longer exists.
      </p>
    </>
  )
}

function NotePreview({ path }: { path: string }) {
  const [note, setNote] = useState<Note | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    let cancelled = false
    setNote(null)
    setError(false)
    api
      .readNote(path)
      .then((n) => !cancelled && setNote(n))
      .catch(() => !cancelled && setError(true))
    return () => {
      cancelled = true
    }
  }, [path])

  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <FileText className="size-4 text-muted-foreground" />
          {note?.frontmatter.title ?? "Note"}
        </DialogTitle>
        <DialogDescription className="truncate font-mono text-xs">
          {path}
        </DialogDescription>
      </DialogHeader>
      <ScrollArea className="max-h-[60vh]">
        <div className="pr-3">
          {error ? (
            <p className="text-sm text-destructive">Note not found: {path}</p>
          ) : note ? (
            note.body.trim() ? (
              <Markdown>{note.body}</Markdown>
            ) : (
              <p className="text-sm text-muted-foreground">This note is empty.</p>
            )
          ) : (
            <p className="text-sm text-muted-foreground">Loading…</p>
          )}
        </div>
      </ScrollArea>
    </>
  )
}

function BoardPreview({ id }: { id: string }) {
  const board = useBoards((s) => s.data.boards.find((b) => b.id === id))
  const tasks = useBoards((s) => s.data.tasks)
  if (!board) return <Missing what="board" />

  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <SquareKanban className="size-4 text-muted-foreground" />
          {board.name}
        </DialogTitle>
        <DialogDescription>
          {board.columns.length} column{board.columns.length === 1 ? "" : "s"}
        </DialogDescription>
      </DialogHeader>
      <ScrollArea className="max-h-[60vh]">
        <div className="flex flex-col gap-4 pr-3">
          {board.columns.map((col) => {
            const items = tasks
              .filter((t) => t.board_id === board.id && t.column_id === col.id)
              .sort((a, b) => a.order - b.order)
            return (
              <div key={col.id} className="flex flex-col gap-1">
                <div className="flex items-center gap-2 text-sm font-medium">
                  {col.name}
                  <span className="rounded-full bg-muted px-1.5 text-xs text-muted-foreground">
                    {items.length}
                  </span>
                </div>
                <ul className="flex flex-col gap-0.5">
                  {items.map((t) => (
                    <li
                      key={t.id}
                      className="flex items-center gap-1.5 text-sm text-muted-foreground"
                    >
                      {t.done ? (
                        <SquareCheck className="size-3.5 shrink-0" />
                      ) : (
                        <Square className="size-3.5 shrink-0" />
                      )}
                      <span className={t.done ? "line-through" : undefined}>
                        {t.title || "Untitled"}
                      </span>
                    </li>
                  ))}
                  {items.length === 0 && (
                    <li className="text-xs text-muted-foreground">Empty</li>
                  )}
                </ul>
              </div>
            )
          })}
        </div>
      </ScrollArea>
    </>
  )
}

function TaskPreview({ id }: { id: string }) {
  const task = useBoards((s) => s.data.tasks.find((t) => t.id === id))
  const boards = useBoards((s) => s.data.boards)
  if (!task) return <Missing what="task" />

  const board = boards.find((b) => b.id === task.board_id)
  const column = board?.columns.find((c) => c.id === task.column_id)

  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          {task.done ? (
            <SquareCheck className="size-4 text-muted-foreground" />
          ) : (
            <Square className="size-4 text-muted-foreground" />
          )}
          <span className={task.done ? "line-through" : undefined}>
            {task.title || "Untitled task"}
          </span>
        </DialogTitle>
        <DialogDescription className="flex flex-wrap items-center gap-2">
          {board && <span>{board.name}</span>}
          {column && <Badge variant="secondary">{column.name}</Badge>}
          {task.done && <Badge variant="outline">Done</Badge>}
        </DialogDescription>
      </DialogHeader>
      <div className="flex flex-col gap-3">
        {task.due && (
          <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <Clock className="size-3.5" />
            Due {formatDateLong(task.due)} · {formatTime(task.due)}
          </div>
        )}
        <ScrollArea className="max-h-[50vh]">
          <div className="pr-3">
            {task.body.trim() ? (
              <Markdown>{task.body}</Markdown>
            ) : (
              <p className="text-sm text-muted-foreground">No description.</p>
            )}
          </div>
        </ScrollArea>
      </div>
    </>
  )
}

function EventPreview({ id }: { id: string }) {
  const event = useEvents((s) => s.data.events.find((e) => e.id === id))
  if (!event) return <Missing what="event" />

  const when = event.all_day
    ? formatDateLong(event.start)
    : `${formatDateLong(event.start)} · ${formatTime(event.start)}${
        event.end ? `–${formatTime(event.end)}` : ""
      }`

  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <Calendar className="size-4 text-muted-foreground" />
          {event.title || "Untitled event"}
        </DialogTitle>
        <DialogDescription className="flex items-center gap-2">
          {when}
          {event.all_day && <Badge variant="secondary">All day</Badge>}
        </DialogDescription>
      </DialogHeader>
      <div className="flex flex-col gap-3">
        {event.location && (
          <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <MapPin className="size-3.5" />
            {event.location}
          </div>
        )}
        <ScrollArea className="max-h-[50vh]">
          <div className="pr-3">
            {event.description.trim() ? (
              <Markdown>{event.description}</Markdown>
            ) : (
              <p className="text-sm text-muted-foreground">No description.</p>
            )}
          </div>
        </ScrollArea>
      </div>
    </>
  )
}
