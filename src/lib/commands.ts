import type { LucideIcon } from "lucide-react"
import {
  FileText,
  SquareKanban,
  CalendarDays,
  Timer,
  FilePlus,
  Plus,
  Play,
  RotateCcw,
  SkipForward,
  GitBranch,
  Settings,
  Sun,
  Moon,
  Monitor,
  RefreshCw,
} from "lucide-react"
import * as api from "@/lib/api"
import { toast } from "sonner"
import { useUI } from "@/store/ui"
import { useVault } from "@/store/vault"
import { useBoards } from "@/store/boards"
import { usePomodoro } from "@/store/pomodoro"
import { useTheme } from "@/store/theme"

export interface Command {
  id: string
  title: string
  group: string
  icon: LucideIcon
  /** Extra terms matched by the palette's fuzzy filter. */
  keywords?: string
  run: () => void | Promise<void>
}

/** Static command registry for the palette. Actions read stores via
 *  getState() so the list never needs to re-subscribe. The `query` seeds
 *  create actions (e.g. the note title) from whatever the user has typed. */
export function getCommands(query: string): Command[] {
  const ui = useUI.getState()
  const vault = useVault.getState()
  const boards = useBoards.getState()
  const pomodoro = usePomodoro.getState()
  const theme = useTheme.getState()

  return [
    // Navigation
    {
      id: "go-notes",
      title: "Go to Notes",
      group: "Go to",
      icon: FileText,
      keywords: "notes editor",
      run: () => ui.setSection("notes"),
    },
    {
      id: "go-boards",
      title: "Go to Boards",
      group: "Go to",
      icon: SquareKanban,
      keywords: "boards tasks kanban",
      run: () => ui.setSection("boards"),
    },
    {
      id: "go-calendar",
      title: "Go to Calendar",
      group: "Go to",
      icon: CalendarDays,
      keywords: "calendar events",
      run: () => ui.setSection("calendar"),
    },
    {
      id: "go-pomodoro",
      title: "Go to Pomodoro",
      group: "Go to",
      icon: Timer,
      keywords: "pomodoro focus timer",
      run: () => ui.setSection("pomodoro"),
    },

    // Create
    {
      id: "new-note",
      title: query ? `Create note "${query}"` : "Create new note",
      group: "Create",
      icon: FilePlus,
      keywords: "new note add create",
      run: async () => {
        const title =
          query ||
          (await ui.ask({
            title: "New note",
            placeholder: "Title",
            confirmText: "Create",
          }))
        if (title) await vault.newNote("notes", title)
      },
    },
    {
      id: "new-board",
      title: "Create new board",
      group: "Create",
      icon: Plus,
      keywords: "new board add create kanban",
      run: async () => {
        const name = await ui.ask({
          title: "New board",
          placeholder: "Board name",
          defaultValue: query,
          confirmText: "Create",
        })
        if (name) await boards.createBoard(name)
      },
    },

    // Pomodoro
    {
      id: "pomodoro-toggle",
      title: pomodoro.running ? "Pomodoro: Pause" : "Pomodoro: Start",
      group: "Pomodoro",
      icon: Play,
      keywords: "pomodoro start pause focus timer",
      run: () => pomodoro.toggle(),
    },
    {
      id: "pomodoro-reset",
      title: "Pomodoro: Reset",
      group: "Pomodoro",
      icon: RotateCcw,
      keywords: "pomodoro reset timer",
      run: () => pomodoro.reset(),
    },
    {
      id: "pomodoro-skip",
      title: "Pomodoro: Skip phase",
      group: "Pomodoro",
      icon: SkipForward,
      keywords: "pomodoro skip next phase",
      run: () => pomodoro.skip(),
    },

    // View
    {
      id: "toggle-git",
      title: ui.gitOpen ? "Hide source control" : "Show source control",
      group: "View",
      icon: GitBranch,
      keywords: "git source control commit panel",
      run: () => ui.toggleGit(),
    },
    {
      id: "open-settings",
      title: "Open settings",
      group: "View",
      icon: Settings,
      keywords: "settings preferences config",
      run: () => ui.setSettingsOpen(true),
    },
    {
      id: "theme-light",
      title: "Theme: Light",
      group: "View",
      icon: Sun,
      keywords: "theme light appearance",
      run: () => theme.setTheme("light"),
    },
    {
      id: "theme-dark",
      title: "Theme: Dark",
      group: "View",
      icon: Moon,
      keywords: "theme dark appearance",
      run: () => theme.setTheme("dark"),
    },
    {
      id: "theme-system",
      title: "Theme: System",
      group: "View",
      icon: Monitor,
      keywords: "theme system auto appearance",
      run: () => theme.setTheme("system"),
    },

    // Index
    {
      id: "reindex",
      title: "Rebuild search index",
      group: "View",
      icon: RefreshCw,
      keywords: "reindex rebuild search index",
      run: () =>
        api.reindexVault().then(() => toast.success("Reindexed")),
    },
  ]
}

/** Case-insensitive substring match over title + keywords. */
export function matchesCommand(cmd: Command, query: string): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return true
  const hay = `${cmd.title} ${cmd.keywords ?? ""}`.toLowerCase()
  return q.split(/\s+/).every((term) => hay.includes(term))
}
