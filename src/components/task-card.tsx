import type { DragEvent } from "react"
import { CalendarClock, Bell } from "lucide-react"
import { Checkbox } from "@/components/ui/checkbox"
import { Markdown } from "@/components/markdown"
import { cn } from "@/lib/utils"
import { formatDateTime } from "@/lib/datetime"
import { useBoards } from "@/store/boards"
import type { Task } from "@/lib/api"

export function TaskCard({
  task,
  onOpen,
  dragProps,
}: {
  task: Task
  onOpen: () => void
  dragProps: {
    draggable: boolean
    onDragStart: (e: DragEvent) => void
    onDragEnd: (e: DragEvent) => void
  }
}) {
  const updateTask = useBoards((s) => s.updateTask)
  const overdue =
    !!task.due && !task.done && new Date(task.due).getTime() < Date.now()

  return (
    <div
      {...dragProps}
      onClick={onOpen}
      className={cn(
        "group cursor-pointer rounded-lg border bg-card p-2.5 shadow-xs transition-colors hover:border-primary/40",
        task.done && "opacity-60",
      )}
    >
      <div className="flex items-start gap-2">
        <Checkbox
          checked={task.done}
          onCheckedChange={(v) => updateTask(task.id, { done: Boolean(v) })}
          onClick={(e) => e.stopPropagation()}
          className="mt-0.5"
        />
        <div className="min-w-0 flex-1">
          <p
            className={cn(
              "text-sm leading-snug",
              task.done && "text-muted-foreground line-through",
            )}
          >
            {task.title}
          </p>
          {task.body.trim() && (
            <div className="mt-1 max-h-20 overflow-hidden text-muted-foreground">
              <Markdown>{task.body}</Markdown>
            </div>
          )}
          {(task.due || task.remind_at) && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1">
              {task.due && (
                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-medium",
                    overdue
                      ? "border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400"
                      : "border-border bg-muted text-muted-foreground",
                  )}
                >
                  <CalendarClock className="size-2.5" />
                  {formatDateTime(task.due)}
                </span>
              )}
              {task.remind_at && !task.reminded && (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-400">
                  <Bell className="size-2.5" />
                  {formatDateTime(task.remind_at)}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
