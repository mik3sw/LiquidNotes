import { create } from "zustand"
import { toast } from "sonner"
import * as api from "@/lib/api"
import type { BoardsData, TaskPatch } from "@/lib/api"

const EMPTY: BoardsData = { boards: [], tasks: [] }

interface BoardsStore {
  data: BoardsData
  activeBoardId: string | null
  loaded: boolean

  load: () => Promise<void>
  reset: () => void
  setActiveBoard: (id: string | null) => void

  createBoard: (name: string) => Promise<void>
  renameBoard: (id: string, name: string) => Promise<void>
  deleteBoard: (id: string) => Promise<void>

  addColumn: (boardId: string, name: string) => Promise<void>
  renameColumn: (boardId: string, columnId: string, name: string) => Promise<void>
  deleteColumn: (boardId: string, columnId: string) => Promise<void>
  reorderColumns: (boardId: string, orderedIds: string[]) => Promise<void>

  createTask: (boardId: string, columnId: string, title: string) => Promise<void>
  updateTask: (id: string, patch: TaskPatch) => Promise<void>
  moveTask: (id: string, columnId: string, order: number) => Promise<void>
  deleteTask: (id: string) => Promise<void>
}

export const useBoards = create<BoardsStore>((set, get) => {
  /** Run a mutation, then reload the document from disk. */
  const run = async (fn: () => Promise<unknown>) => {
    try {
      await fn()
      await get().load()
    } catch (e) {
      toast.error(String(e))
    }
  }

  return {
    data: EMPTY,
    activeBoardId: null,
    loaded: false,

    load: async () => {
      try {
        const data = await api.boardsLoad()
        set((s) => {
          const active = data.boards.some((b) => b.id === s.activeBoardId)
            ? s.activeBoardId
            : (data.boards[0]?.id ?? null)
          return { data, activeBoardId: active, loaded: true }
        })
      } catch (e) {
        toast.error(String(e))
      }
    },

    reset: () => set({ data: EMPTY, activeBoardId: null, loaded: false }),

    setActiveBoard: (id) => set({ activeBoardId: id }),

    createBoard: async (name) => {
      try {
        const board = await api.boardCreate(name)
        await get().load()
        set({ activeBoardId: board.id })
      } catch (e) {
        toast.error(String(e))
      }
    },
    renameBoard: (id, name) => run(() => api.boardRename(id, name)),
    deleteBoard: (id) => run(() => api.boardDelete(id)),

    addColumn: (boardId, name) => run(() => api.columnAdd(boardId, name)),
    renameColumn: (boardId, columnId, name) =>
      run(() => api.columnRename(boardId, columnId, name)),
    deleteColumn: (boardId, columnId) =>
      run(() => api.columnDelete(boardId, columnId)),
    reorderColumns: (boardId, orderedIds) =>
      run(() => api.columnReorder(boardId, orderedIds)),

    createTask: (boardId, columnId, title) =>
      run(() => api.taskCreate(boardId, columnId, title)),
    updateTask: (id, patch) => run(() => api.taskUpdate(id, patch)),
    moveTask: (id, columnId, order) =>
      run(() => api.taskMove(id, columnId, order)),
    deleteTask: (id) => run(() => api.taskDelete(id)),
  }
})
