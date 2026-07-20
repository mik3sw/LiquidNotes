import { useEffect, useRef, useState } from "react"
import { Trash2, CalendarClock, Bell, ChevronsUpDown, Check } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Checkbox } from "@/components/ui/checkbox"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { MentionTextarea } from "@/components/mention-textarea"
import { toLocalInput, fromLocalInput } from "@/lib/datetime"
import { useBoards } from "@/store/boards"
import type { Task } from "@/lib/api"

export function TaskDialog({
  task,
  onClose,
}: {
  task: Task | null
  onClose: () => void
}) {
  const data = useBoards((s) => s.data)
  const updateTask = useBoards((s) => s.updateTask)
  const moveTask = useBoards((s) => s.moveTask)
  const deleteTask = useBoards((s) => s.deleteTask)

  const [title, setTitle] = useState("")
  const [body, setBody] = useState("")
  const saved = useRef({ title: "", body: "" })

  // Seed local fields when a different task opens (keyed on id so store reloads
  // of the same task don't clobber in-progress edits).
  useEffect(() => {
    if (task) {
      setTitle(task.title)
      setBody(task.body)
      saved.current = { title: task.title, body: task.body }
    }
  }, [task?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!task) return null

  const board = data.boards.find((b) => b.id === task.board_id)
  const column = board?.columns.find((c) => c.id === task.column_id)

  const flushTitle = () => {
    const t = title.trim()
    if (t && t !== saved.current.title) {
      saved.current.title = t
      updateTask(task.id, { title: t })
    }
  }
  const flushBody = () => {
    if (body !== saved.current.body) {
      saved.current.body = body
      updateTask(task.id, { body })
    }
  }

  const close = () => {
    flushTitle()
    flushBody()
    onClose()
  }

  return (
    <Dialog open={task !== null} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-w-lg sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="sr-only">Edit task</DialogTitle>
          <div className="flex items-start gap-2 pr-6">
            <Checkbox
              checked={task.done}
              onCheckedChange={(v) => updateTask(task.id, { done: Boolean(v) })}
              className="mt-1.5"
            />
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={flushTitle}
              placeholder="Task title"
              className="border-0 px-0 text-base font-medium shadow-none focus-visible:ring-0"
            />
          </div>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          {/* Column */}
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Column</span>
            <DropdownMenu>
              <DropdownMenuTrigger className="inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-sm hover:bg-accent">
                {column?.name ?? "—"}
                <ChevronsUpDown className="size-3 opacity-70" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                {board?.columns.map((c) => (
                  <DropdownMenuItem
                    key={c.id}
                    onClick={() => moveTask(task.id, c.id, 9999)}
                  >
                    <span className="flex-1">{c.name}</span>
                    {c.id === task.column_id && <Check className="size-4" />}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {/* Description with @note mentions */}
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted-foreground">
              Description — type @ to link a note
            </label>
            <MentionTextarea
              value={body}
              onChange={setBody}
              placeholder="Add details, or @mention a note…"
              rows={5}
            />
            <div className="flex justify-end">
              <Button variant="ghost" size="sm" onClick={flushBody}>
                Save description
              </Button>
            </div>
          </div>

          {/* Due + reminder */}
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
              <span className="flex items-center gap-1">
                <CalendarClock className="size-3.5" /> Due
              </span>
              <Input
                type="datetime-local"
                value={toLocalInput(task.due)}
                onChange={(e) =>
                  updateTask(task.id, { due: fromLocalInput(e.target.value) })
                }
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
              <span className="flex items-center gap-1">
                <Bell className="size-3.5" /> Remind me
              </span>
              <Input
                type="datetime-local"
                value={toLocalInput(task.remind_at)}
                onChange={(e) =>
                  updateTask(task.id, {
                    remind_at: fromLocalInput(e.target.value),
                  })
                }
              />
            </label>
          </div>

          <div className="flex items-center justify-between border-t pt-3">
            <Button
              variant="ghost"
              size="sm"
              className="text-destructive hover:text-destructive"
              onClick={() => {
                deleteTask(task.id)
                onClose()
              }}
            >
              <Trash2 data-icon="inline-start" />
              Delete task
            </Button>
            <Button variant="outline" size="sm" onClick={close}>
              Done
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
