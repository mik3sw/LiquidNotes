import { invoke } from "@tauri-apps/api/core"
import { listen, type UnlistenFn } from "@tauri-apps/api/event"

/**
 * Subscribe to backend `vault-changed` events (emitted by the file watcher).
 * Resilient to the Tauri IPC not being ready yet (e.g. during dev HMR): failures
 * are swallowed instead of surfacing as unhandled promise rejections. Returns an
 * unsubscribe function.
 */
export function onVaultChanged(cb: () => void): () => void {
  let unlisten: UnlistenFn | null = null
  let cancelled = false
  listen("vault-changed", cb)
    .then((fn) => {
      if (cancelled) fn()
      else unlisten = fn
    })
    .catch(() => {})
  return () => {
    cancelled = true
    unlisten?.()
  }
}

// --- Types mirroring the Rust models ------------------------------------

export interface NoteFrontmatter {
  id: string
  title: string
  created: string
  updated: string
  tags: string[]
}

export interface Note {
  path: string
  frontmatter: NoteFrontmatter
  body: string
}

export type TreeNode =
  | { kind: "folder"; name: string; path: string; children: TreeNode[] }
  | { kind: "note"; name: string; path: string; title: string }

export interface VaultInfo {
  id: string
  name: string
  path: string
}

export interface SearchHit {
  path: string
  title: string
  snippet: string
}

export interface StatusEntry {
  path: string
  status: string
  staged: boolean
}

export interface CommitInfo {
  id: string
  short_id: string
  summary: string
  author: string
  time: number
  parents: string[]
  refs: string[]
}

export interface GitInfo {
  is_repo: boolean
  branch: string | null
  remote: string | null
  changed: number
}

// --- Boards / tasks ------------------------------------------------------

export interface Column {
  id: string
  name: string
}

export interface Board {
  id: string
  name: string
  columns: Column[]
  order: number
}

export interface Task {
  id: string
  board_id: string
  column_id: string
  title: string
  body: string
  order: number
  due: string | null
  remind_at: string | null
  reminded: boolean
  done: boolean
  created: string
  updated: string
}

export interface BoardsData {
  boards: Board[]
  tasks: Task[]
}

/** Partial task update. Omit a field to leave it unchanged; pass `null` for
 * `due`/`remind_at` to clear it. */
export interface TaskPatch {
  title?: string
  body?: string
  done?: boolean
  reminded?: boolean
  due?: string | null
  remind_at?: string | null
}

// --- Calendar / events ---------------------------------------------------

export interface Event {
  id: string
  title: string
  description: string
  location: string
  start: string
  end: string | null
  all_day: boolean
  remind_at: string | null
  reminded: boolean
  created: string
  updated: string
}

export interface EventsData {
  events: Event[]
}

/** Partial event update. Omit a field to leave it unchanged; pass `null` for
 * `end`/`remind_at` to clear it. */
export interface EventPatch {
  title?: string
  description?: string
  location?: string
  start?: string
  all_day?: boolean
  reminded?: boolean
  end?: string | null
  remind_at?: string | null
}

// --- Vault ---------------------------------------------------------------

export const createVault = (path: string, name?: string) =>
  invoke<VaultInfo>("create_vault", { path, name })

export const openVault = (path: string) =>
  invoke<VaultInfo>("open_vault", { path })

export const listVaults = () => invoke<VaultInfo[]>("list_vaults")

export const openLastVault = () => invoke<VaultInfo | null>("open_last_vault")

export const getOpenVault = () => invoke<VaultInfo | null>("get_open_vault")

export const vaultTree = () => invoke<TreeNode[]>("vault_tree")

// --- Notes ---------------------------------------------------------------

export const readNote = (path: string) => invoke<Note>("read_note", { path })

export const writeNote = (path: string, body: string) =>
  invoke<Note>("write_note", { path, body })

export const createNote = (folder: string, title: string) =>
  invoke<Note>("create_note", { folder, title })

export const renameNote = (path: string, newTitle: string) =>
  invoke<Note>("rename_note", { path, newTitle })

export const moveNote = (path: string, dest: string) =>
  invoke<string>("move_note", { path, dest })

export const moveFolder = (path: string, dest: string) =>
  invoke<string>("move_folder", { path, dest })

export const deleteNote = (path: string) => invoke<void>("delete_note", { path })

export const createFolder = (path: string) =>
  invoke<void>("create_folder", { path })

export const deleteFolder = (path: string) =>
  invoke<void>("delete_folder", { path })

// --- Search --------------------------------------------------------------

export const searchNotes = (query: string) =>
  invoke<SearchHit[]>("search_notes", { query })

export const reindexVault = () => invoke<void>("reindex_vault")

// --- Git -----------------------------------------------------------------

export const gitInfo = () => invoke<GitInfo>("git_info")
export const gitInit = () => invoke<void>("git_init")
export const gitStatus = () => invoke<StatusEntry[]>("git_status")
export const gitCommit = (message: string) =>
  invoke<string>("git_commit", { message })
export const gitCommitStaged = (message: string) =>
  invoke<string>("git_commit_staged", { message })
export const gitStage = (paths: string[]) =>
  invoke<void>("git_stage", { paths })
export const gitUnstage = (paths: string[]) =>
  invoke<void>("git_unstage", { paths })
export const gitCurrentBranch = () => invoke<string>("git_current_branch")
export const gitListBranches = () => invoke<string[]>("git_list_branches")
export const gitCreateBranch = (name: string) =>
  invoke<void>("git_create_branch", { name })
export const gitCheckout = (name: string) =>
  invoke<void>("git_checkout", { name })
export const gitBranchSwitch = (name: string, carry: boolean) =>
  invoke<void>("git_branch_switch", { name, carry })
export const gitMerge = (name: string) => invoke<string>("git_merge", { name })
export const gitDiscardAll = () => invoke<void>("git_discard_all")
export const gitDiscardPaths = (paths: string[]) =>
  invoke<void>("git_discard_paths", { paths })
export const gitRevert = (id: string) => invoke<string>("git_revert", { id })
export const gitLog = (limit?: number) =>
  invoke<CommitInfo[]>("git_log", { limit })
export const gitDiff = (path?: string) => invoke<string>("git_diff", { path })
export const gitSetRemote = (url: string) =>
  invoke<void>("git_set_remote", { url })
export const gitGetRemote = () => invoke<string | null>("git_get_remote")
export const gitSetToken = (host: string, token: string) =>
  invoke<void>("git_set_token", { host, token })
export const gitHasToken = (host: string) =>
  invoke<boolean>("git_has_token", { host })
export const gitPush = () => invoke<string>("git_push")
export const gitPull = () => invoke<string>("git_pull")

// --- Boards / tasks ------------------------------------------------------

export const boardsLoad = () => invoke<BoardsData>("boards_load")
export const boardCreate = (name: string) =>
  invoke<Board>("board_create", { name })
export const boardRename = (id: string, name: string) =>
  invoke<void>("board_rename", { id, name })
export const boardDelete = (id: string) => invoke<void>("board_delete", { id })

export const columnAdd = (boardId: string, name: string) =>
  invoke<Column>("column_add", { boardId, name })
export const columnRename = (boardId: string, columnId: string, name: string) =>
  invoke<void>("column_rename", { boardId, columnId, name })
export const columnDelete = (boardId: string, columnId: string) =>
  invoke<void>("column_delete", { boardId, columnId })
export const columnReorder = (boardId: string, orderedIds: string[]) =>
  invoke<void>("column_reorder", { boardId, orderedIds })

export const taskCreate = (boardId: string, columnId: string, title: string) =>
  invoke<Task>("task_create", { boardId, columnId, title })
export const taskUpdate = (id: string, patch: TaskPatch) =>
  invoke<Task>("task_update", { id, patch })
export const taskMove = (id: string, columnId: string, order: number) =>
  invoke<void>("task_move", { id, columnId, order })
export const taskDelete = (id: string) => invoke<void>("task_delete", { id })

// --- Calendar / events ---------------------------------------------------

export const eventsLoad = () => invoke<EventsData>("events_load")
export const eventCreate = (title: string, start: string, allDay: boolean) =>
  invoke<Event>("event_create", { title, start, allDay })
export const eventUpdate = (id: string, patch: EventPatch) =>
  invoke<Event>("event_update", { id, patch })
export const eventDelete = (id: string) => invoke<void>("event_delete", { id })
