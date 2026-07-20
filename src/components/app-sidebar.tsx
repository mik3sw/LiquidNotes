import {
  Notebook,
  Calendar,
  SquareKanban,
  Timer,
  ChevronsUpDown,
  Check,
  FolderOpen,
  FolderPlus,
  Plus,
  Search,
  Vault,
  Waves,
} from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Input } from "@/components/ui/input"
import { Checkbox } from "@/components/ui/checkbox"
import { NoteTree } from "@/components/note-tree"
import { BoardList } from "@/components/board-list"
import { useVault } from "@/store/vault"
import { useEvents } from "@/store/events"
import { usePomodoro } from "@/store/pomodoro"
import { useUI, type Section } from "@/store/ui"
import { useEffect, useState } from "react"
import * as api from "@/lib/api"
import type { VaultInfo } from "@/lib/api"
import { formatDateLong, formatTime } from "@/lib/datetime"

const NAV: {
  icon: typeof Notebook
  label: string
  section?: Section
}[] = [
  { icon: Notebook, label: "Notes", section: "notes" },
  { icon: SquareKanban, label: "Boards", section: "boards" },
  { icon: Calendar, label: "Calendar", section: "calendar" },
  { icon: Timer, label: "Pomodoro", section: "pomodoro" },
]

export function AppSidebar() {
  const vault = useVault((s) => s.vault)
  const tree = useVault((s) => s.tree)
  const switchVault = useVault((s) => s.switchVault)
  const pickAndOpenVault = useVault((s) => s.pickAndOpenVault)
  const pickAndCreateVault = useVault((s) => s.pickAndCreateVault)
  const newNote = useVault((s) => s.newNote)
  const newFolder = useVault((s) => s.newFolder)
  const setPaletteOpen = useUI((s) => s.setPaletteOpen)
  const section = useUI((s) => s.section)
  const setSection = useUI((s) => s.setSection)
  const ask = useUI((s) => s.ask)
  const [known, setKnown] = useState<VaultInfo[]>([])

  useEffect(() => {
    api.listVaults().then(setKnown).catch(() => {})
  }, [vault])

  const addNote = async () => {
    const title = await ask({
      title: "New note",
      placeholder: "Title",
      confirmText: "Create",
    })
    if (title) await newNote("notes", title)
  }
  const addFolder = async () => {
    const name = await ask({
      title: "New folder",
      label: "At the vault root",
      placeholder: "Folder name",
      confirmText: "Create",
    })
    if (name) await newFolder("notes", name)
  }

  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      {/* Vault switcher */}
      <div className="p-2">
        <DropdownMenu>
          <DropdownMenuTrigger className="flex w-full items-center gap-2 rounded-md p-2 text-left hover:bg-sidebar-accent">
            <div className="flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <Waves className="size-4" />
            </div>
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm font-medium">
                {vault?.name ?? "No vault"}
              </span>
              <span className="truncate text-xs text-muted-foreground">
                {vault?.path ?? "Open or create one"}
              </span>
            </div>
            <ChevronsUpDown className="size-4 text-muted-foreground" />
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-64" align="start">
            <DropdownMenuGroup>
              {known.map((v) => (
                <DropdownMenuItem key={v.id} onClick={() => switchVault(v.path)}>
                  <Vault data-icon="inline-start" />
                  <span className="flex-1 truncate">{v.name}</span>
                  {vault?.id === v.id && <Check className="size-4" />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={pickAndOpenVault}>
              <FolderOpen data-icon="inline-start" />
              Open vault…
            </DropdownMenuItem>
            <DropdownMenuItem onClick={pickAndCreateVault}>
              <FolderPlus data-icon="inline-start" />
              Create new vault…
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <Separator />

      {/* Section nav */}
      <nav className="flex flex-col gap-0.5 p-2">
        {NAV.map((item) => {
          const active = item.section === section
          return (
            <button
              key={item.label}
              disabled={!item.section}
              onClick={() => item.section && setSection(item.section)}
              title={item.section ? item.label : "Coming in a later phase"}
              data-active={active}
              className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-sidebar-accent disabled:cursor-default disabled:opacity-50 data-[active=true]:bg-sidebar-accent data-[active=true]:font-medium"
            >
              <item.icon className="size-4" />
              <span className="flex-1 text-left">{item.label}</span>
              {!item.section && (
                <Badge variant="outline" className="text-[10px]">
                  soon
                </Badge>
              )}
            </button>
          )
        })}
      </nav>

      <Separator />

      {section === "notes" ? (
        <>
          {/* Notes toolbar */}
          <div className="flex items-center justify-between px-3 py-2">
            <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Notes
            </span>
            <div className="flex items-center gap-0.5">
              <Button variant="ghost" size="icon" onClick={() => setPaletteOpen(true)}>
                <Search className="size-4" />
              </Button>
              <Button variant="ghost" size="icon" onClick={addFolder}>
                <FolderPlus className="size-4" />
              </Button>
              <Button variant="ghost" size="icon" onClick={addNote}>
                <Plus className="size-4" />
              </Button>
            </div>
          </div>

          <ScrollArea className="min-h-0 flex-1">
            <div className="px-1 pb-4">
              <NoteTree nodes={tree} />
            </div>
          </ScrollArea>
        </>
      ) : section === "boards" ? (
        <BoardList />
      ) : section === "calendar" ? (
        <UpcomingEvents />
      ) : (
        <PomodoroPanel />
      )}
    </div>
  )
}

/** Sidebar panel for the calendar section: the next handful of upcoming events. */
function UpcomingEvents() {
  const events = useEvents((s) => s.data.events)

  const now = Date.now()
  const upcoming = events
    .filter((e) => {
      const t = new Date(e.end ?? e.start).getTime()
      return !Number.isNaN(t) && t >= now
    })
    .sort((a, b) => a.start.localeCompare(b.start))
    .slice(0, 12)

  return (
    <>
      <div className="px-3 py-2">
        <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Upcoming
        </span>
      </div>
      <ScrollArea className="min-h-0 flex-1">
        <div className="flex flex-col gap-1 px-2 pb-4">
          {upcoming.length === 0 ? (
            <p className="px-1 py-2 text-xs text-muted-foreground">
              No upcoming events. Click a day to add one.
            </p>
          ) : (
            upcoming.map((e) => (
              <div
                key={e.id}
                className="rounded-md px-2 py-1.5 hover:bg-sidebar-accent"
              >
                <div className="truncate text-sm">{e.title || "Untitled"}</div>
                <div className="text-xs text-muted-foreground">
                  {formatDateLong(e.start)}
                  {!e.all_day && ` · ${formatTime(e.start)}`}
                </div>
              </div>
            ))
          )}
        </div>
      </ScrollArea>
    </>
  )
}

/** Sidebar panel for the pomodoro section: durations, options and stats. */
function PomodoroPanel() {
  const config = usePomodoro((s) => s.config)
  const completed = usePomodoro((s) => s.completed)
  const setConfig = usePomodoro((s) => s.setConfig)
  const resetStats = usePomodoro((s) => s.resetStats)

  const durations: { key: "workMin" | "shortMin" | "longMin"; label: string }[] = [
    { key: "workMin", label: "Focus" },
    { key: "shortMin", label: "Short break" },
    { key: "longMin", label: "Long break" },
  ]

  return (
    <ScrollArea className="min-h-0 flex-1">
      <div className="flex flex-col gap-4 p-3">
        <div>
          <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Durations (min)
          </span>
          <div className="mt-2 flex flex-col gap-2">
            {durations.map(({ key, label }) => (
              <label key={key} className="flex items-center justify-between gap-2 text-sm">
                <span className="text-muted-foreground">{label}</span>
                <Input
                  type="number"
                  min={1}
                  max={180}
                  value={config[key]}
                  onChange={(e) =>
                    setConfig({ [key]: Math.max(1, Number(e.target.value) || 1) })
                  }
                  className="h-8 w-20"
                />
              </label>
            ))}
            <label className="flex items-center justify-between gap-2 text-sm">
              <span className="text-muted-foreground">Long break every</span>
              <Input
                type="number"
                min={1}
                max={12}
                value={config.longEvery}
                onChange={(e) =>
                  setConfig({ longEvery: Math.max(1, Number(e.target.value) || 1) })
                }
                className="h-8 w-20"
              />
            </label>
          </div>
        </div>

        <label className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={config.autoStart}
            onCheckedChange={(v) => setConfig({ autoStart: Boolean(v) })}
          />
          Auto-start next phase
        </label>

        <Separator />

        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">Completed</span>
          <div className="flex items-center gap-2">
            <span className="font-medium tabular-nums">{completed}</span>
            {completed > 0 && (
              <Button variant="ghost" size="sm" onClick={resetStats}>
                Reset
              </Button>
            )}
          </div>
        </div>
      </div>
    </ScrollArea>
  )
}
