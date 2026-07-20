import { Plus, SquareKanban, MoreHorizontal, Pencil, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useBoards } from "@/store/boards"
import { useUI } from "@/store/ui"

export function BoardList() {
  const boards = useBoards((s) => s.data.boards)
  const tasks = useBoards((s) => s.data.tasks)
  const activeBoardId = useBoards((s) => s.activeBoardId)
  const setActiveBoard = useBoards((s) => s.setActiveBoard)
  const createBoard = useBoards((s) => s.createBoard)
  const renameBoard = useBoards((s) => s.renameBoard)
  const deleteBoard = useBoards((s) => s.deleteBoard)
  const ask = useUI((s) => s.ask)
  const confirm = useUI((s) => s.confirm)

  const add = async () => {
    const name = await ask({
      title: "New board",
      placeholder: "Board name",
      confirmText: "Create",
    })
    if (name) await createBoard(name)
  }

  const rename = async (id: string, current: string) => {
    const name = await ask({
      title: "Rename board",
      defaultValue: current,
      confirmText: "Save",
    })
    if (name) await renameBoard(id, name)
  }

  const remove = async (id: string, name: string) => {
    const count = tasks.filter((t) => t.board_id === id).length
    const ok = await confirm({
      title: `Delete "${name}"?`,
      description: `This deletes the board and its ${count} task(s). This can't be undone.`,
    })
    if (ok) await deleteBoard(id)
  }

  return (
    <>
      <div className="flex items-center justify-between px-3 py-2">
        <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Boards
        </span>
        <Button variant="ghost" size="icon" onClick={add} title="New board">
          <Plus className="size-4" />
        </Button>
      </div>
      <ScrollArea className="min-h-0 flex-1">
        <div className="flex flex-col gap-0.5 px-2 pb-4">
          {boards.length === 0 && (
            <p className="px-2 py-1 text-xs text-muted-foreground">
              No boards yet.
            </p>
          )}
          {boards.map((b) => (
            <div
              key={b.id}
              data-active={b.id === activeBoardId}
              className="group flex items-center gap-1 rounded-md px-2 py-1.5 text-sm hover:bg-sidebar-accent data-[active=true]:bg-sidebar-accent data-[active=true]:font-medium"
            >
              <button
                onClick={() => setActiveBoard(b.id)}
                className="flex min-w-0 flex-1 items-center gap-2 text-left"
              >
                <SquareKanban className="size-4 shrink-0 text-muted-foreground" />
                <span className="truncate">{b.name}</span>
              </button>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={<Button variant="ghost" size="icon-sm" />}
                  className="opacity-0 group-hover:opacity-100 data-[popup-open]:opacity-100"
                >
                  <MoreHorizontal className="size-4" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => rename(b.id, b.name)}>
                    <Pencil data-icon="inline-start" />
                    Rename
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => remove(b.id, b.name)}
                    className="text-destructive data-highlighted:text-destructive"
                  >
                    <Trash2 data-icon="inline-start" />
                    Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          ))}
        </div>
      </ScrollArea>
    </>
  )
}
