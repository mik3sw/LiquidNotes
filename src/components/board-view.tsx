import { useState, type DragEvent } from "react"
import { Plus, MoreHorizontal, SquareKanban, Pencil, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area"
import {
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  EmptyDescription,
  EmptyContent,
} from "@/components/ui/empty"
import { TaskCard } from "@/components/task-card"
import { TaskDialog } from "@/components/task-dialog"
import { cn } from "@/lib/utils"
import { useBoards } from "@/store/boards"
import { useUI } from "@/store/ui"
import type { Column, Task } from "@/lib/api"

const CARD_MIME = "application/x-noteapp-task"
// WKWebView drops custom dataTransfer types; mirror the payload in a module var.
let currentCard: { id: string; column: string } | null = null
// Off-screen clone used as the drag ghost; removed on drag end.
let dragGhost: HTMLElement | null = null

function isCardDrag(e: DragEvent) {
  return currentCard != null || e.dataTransfer.types.includes(CARD_MIME)
}

/** Use a body-level clone of the card as the drag image. Setting the drag image
 *  to the live node fails in WKWebView because the card is clipped by the
 *  scroll-area viewport, so the engine snapshots the whole column instead. The
 *  clone lives outside that overflow container, so the ghost is just the card. */
function setCardDragImage(e: DragEvent) {
  const el = e.currentTarget as HTMLElement
  const rect = el.getBoundingClientRect()
  const ghost = el.cloneNode(true) as HTMLElement
  ghost.style.position = "fixed"
  ghost.style.top = "0"
  ghost.style.left = "0"
  ghost.style.width = `${rect.width}px`
  ghost.style.margin = "0"
  ghost.style.pointerEvents = "none"
  // Kept on-screen (0,0) but pushed behind everything so it renders yet stays
  // invisible; off-screen negative coords aren't snapshotted in WebKit.
  ghost.style.zIndex = "-1"
  ghost.style.opacity = "0.999"
  document.body.appendChild(ghost)
  clearDragGhost()
  dragGhost = ghost
  e.dataTransfer.setDragImage(ghost, e.clientX - rect.left, e.clientY - rect.top)
}

function clearDragGhost() {
  dragGhost?.remove()
  dragGhost = null
}

export function BoardView() {
  const data = useBoards((s) => s.data)
  const activeBoardId = useBoards((s) => s.activeBoardId)
  const createBoard = useBoards((s) => s.createBoard)
  const addColumn = useBoards((s) => s.addColumn)
  const ask = useUI((s) => s.ask)
  const [openTaskId, setOpenTaskId] = useState<string | null>(null)

  const board = data.boards.find((b) => b.id === activeBoardId)
  const openTask = data.tasks.find((t) => t.id === openTaskId) ?? null

  const newBoard = async () => {
    const name = await ask({
      title: "New board",
      placeholder: "Board name",
      confirmText: "Create",
    })
    if (name) await createBoard(name)
  }

  if (!board) {
    return (
      <div className="flex h-full items-center justify-center p-8">
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SquareKanban />
            </EmptyMedia>
            <EmptyTitle>No board yet</EmptyTitle>
            <EmptyDescription>
              Create a board to organize tasks into columns like To do, Doing and
              Done.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button onClick={newBoard}>
              <Plus data-icon="inline-start" />
              Create board
            </Button>
          </EmptyContent>
        </Empty>
      </div>
    )
  }

  const addNewColumn = async () => {
    const name = await ask({
      title: "New column",
      placeholder: "Column name",
      confirmText: "Add",
    })
    if (name) await addColumn(board.id, name)
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 px-4 py-3">
        <SquareKanban className="size-4 text-primary" />
        <span className="text-sm font-medium">{board.name}</span>
      </div>

      <ScrollArea className="min-h-0 flex-1">
        <div className="flex items-start gap-3 p-4">
          {board.columns.map((col) => (
            <BoardColumn
              key={col.id}
              boardId={board.id}
              column={col}
              tasks={data.tasks
                .filter((t) => t.column_id === col.id && t.board_id === board.id)
                .sort((a, b) => a.order - b.order)}
              onOpenTask={setOpenTaskId}
            />
          ))}
          <Button
            variant="ghost"
            className="h-9 w-64 shrink-0 justify-start border border-dashed text-muted-foreground"
            onClick={addNewColumn}
          >
            <Plus data-icon="inline-start" />
            Add column
          </Button>
        </div>
        <ScrollBar orientation="horizontal" />
      </ScrollArea>

      <TaskDialog task={openTask} onClose={() => setOpenTaskId(null)} />
    </div>
  )
}

function BoardColumn({
  boardId,
  column,
  tasks,
  onOpenTask,
}: {
  boardId: string
  column: Column
  tasks: Task[]
  onOpenTask: (id: string) => void
}) {
  const createTask = useBoards((s) => s.createTask)
  const moveTask = useBoards((s) => s.moveTask)
  const renameColumn = useBoards((s) => s.renameColumn)
  const deleteColumn = useBoards((s) => s.deleteColumn)
  const ask = useUI((s) => s.ask)
  const confirm = useUI((s) => s.confirm)
  const [over, setOver] = useState(false)

  const dropAt = (order: number) => (e: DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setOver(false)
    const card = currentCard
    currentCard = null
    if (card) moveTask(card.id, column.id, order)
  }

  const addCard = async () => {
    const title = await ask({
      title: "New task",
      placeholder: "What needs doing?",
      confirmText: "Add",
    })
    if (title) await createTask(boardId, column.id, title)
  }

  const rename = async () => {
    const name = await ask({
      title: "Rename column",
      defaultValue: column.name,
      confirmText: "Save",
    })
    if (name) await renameColumn(boardId, column.id, name)
  }

  const remove = async () => {
    const ok = await confirm({
      title: `Delete "${column.name}"?`,
      description: `This deletes the column and its ${tasks.length} task(s). This can't be undone.`,
    })
    if (ok) await deleteColumn(boardId, column.id)
  }

  return (
    <div
      onDragOver={(e) => {
        if (isCardDrag(e)) {
          e.preventDefault()
          e.dataTransfer.dropEffect = "move"
          setOver(true)
        }
      }}
      onDragLeave={() => setOver(false)}
      onDrop={dropAt(tasks.length)}
      className={cn(
        "flex w-64 shrink-0 flex-col rounded-xl border bg-muted/40 transition-colors",
        over && "border-primary/50 bg-primary/5",
      )}
    >
      <div className="flex items-center gap-1 px-3 py-2">
        <span className="text-sm font-medium">{column.name}</span>
        <span className="rounded-full bg-muted px-1.5 text-xs text-muted-foreground">
          {tasks.length}
        </span>
        <div className="ml-auto flex items-center">
          <Button variant="ghost" size="icon-sm" onClick={addCard} title="Add task">
            <Plus className="size-4" />
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={<Button variant="ghost" size="icon-sm" />}
            >
              <MoreHorizontal className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={rename}>
                <Pencil data-icon="inline-start" />
                Rename
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={remove}
                className="text-destructive data-highlighted:text-destructive"
              >
                <Trash2 data-icon="inline-start" />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="flex min-h-2 flex-col gap-2 px-2 pb-2">
        {tasks.map((task) => (
          <div key={task.id} onDrop={dropAt(task.order)}>
            <TaskCard
              task={task}
              onOpen={() => onOpenTask(task.id)}
              dragProps={{
                draggable: true,
                onDragStart: (e) => {
                  e.stopPropagation()
                  currentCard = { id: task.id, column: column.id }
                  e.dataTransfer.effectAllowed = "move"
                  setCardDragImage(e)
                  try {
                    e.dataTransfer.setData(CARD_MIME, task.id)
                  } catch {
                    /* module var covers webviews that reject custom MIME */
                  }
                },
                onDragEnd: () => {
                  currentCard = null
                  clearDragGhost()
                },
              }}
            />
          </div>
        ))}
        {tasks.length === 0 && (
          <button
            onClick={addCard}
            className="rounded-lg border border-dashed py-3 text-xs text-muted-foreground hover:bg-accent/50"
          >
            + Add a task
          </button>
        )}
      </div>
    </div>
  )
}
