import { useEffect, useState, type ReactNode } from "react"
import { PanelRight, Search, Settings } from "lucide-react"
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { AppSidebar } from "@/components/app-sidebar"
import { EditorPane } from "@/components/editor-pane"
import { GitPanel } from "@/components/git-panel"
import { BoardView } from "@/components/board-view"
import { CalendarView } from "@/components/calendar-view"
import { PomodoroView } from "@/components/pomodoro-view"
import { PomodoroStatus } from "@/components/pomodoro-status"
import { CommandPalette } from "@/components/command-palette"
import { PromptHost } from "@/components/prompt-host"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { SettingsDialog } from "@/components/settings-dialog"
import { MentionPreviewDialog } from "@/components/mention-preview-dialog"
import { Welcome } from "@/components/welcome"
import { useReminders } from "@/hooks/use-reminders"
import { usePomodoroTimer } from "@/hooks/use-pomodoro"
import { onVaultChanged } from "@/lib/api"
import { useVault } from "@/store/vault"
import { useBoards } from "@/store/boards"
import { useEvents } from "@/store/events"
import { useUI } from "@/store/ui"

export default function App() {
  const vault = useVault((s) => s.vault)
  const bootstrap = useVault((s) => s.bootstrap)
  const refreshTree = useVault((s) => s.refreshTree)
  const newNote = useVault((s) => s.newNote)
  const setPaletteOpen = useUI((s) => s.setPaletteOpen)
  const setSettingsOpen = useUI((s) => s.setSettingsOpen)
  const section = useUI((s) => s.section)
  const [gitOpen, setGitOpen] = useState(true)

  useReminders()
  usePomodoroTimer()

  useEffect(() => {
    bootstrap()
  }, [bootstrap])

  // Load (or clear) boards and events whenever the open vault changes.
  useEffect(() => {
    if (vault) {
      useBoards.getState().load()
      useEvents.getState().load()
    } else {
      useBoards.getState().reset()
      useEvents.getState().reset()
    }
  }, [vault])

  // Refresh the tree when the filesystem changes underneath us.
  useEffect(() => onVaultChanged(() => refreshTree()), [refreshTree])

  // Global shortcuts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey
      if (mod && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setPaletteOpen(true)
      } else if (mod && e.key.toLowerCase() === "n") {
        e.preventDefault()
        if (vault) newNote("notes", "Untitled")
      } else if (mod && e.key.toLowerCase() === "j") {
        e.preventDefault()
        setGitOpen((v) => !v)
      } else if (mod && e.key === ",") {
        e.preventDefault()
        setSettingsOpen(true)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [vault, newNote, setPaletteOpen, setSettingsOpen])

  return (
    <div className="flex h-screen flex-col bg-muted/50 text-foreground">
      <header className="flex h-10 shrink-0 items-center gap-2 px-3">
        {/* Search — looks like a searchbar, opens the command palette (⌘K) */}
        <button
          onClick={() => setPaletteOpen(true)}
          className="flex w-56 items-center gap-2 rounded-md border bg-muted/40 px-2.5 py-1 text-sm text-muted-foreground transition-colors hover:bg-muted"
        >
          <Search className="size-3.5 shrink-0" />
          <span className="flex-1 text-left">Search</span>
          <kbd className="rounded border bg-background px-1 text-[10px]">⌘K</kbd>
        </button>

        {/* Running Pomodoro indicator fills the middle; empty when idle. */}
        <div className="flex min-w-0 flex-1 justify-center">
          <PomodoroStatus />
        </div>

        <div className="flex items-center gap-1">
          {vault && section === "notes" && (
            <Button
              variant={gitOpen ? "secondary" : "ghost"}
              size="icon"
              onClick={() => setGitOpen((v) => !v)}
              title="Toggle source control (⌘J)"
            >
              <PanelRight className="size-4" />
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setSettingsOpen(true)}
            title="Settings (⌘,)"
            aria-label="Settings"
            className="text-muted-foreground"
          >
            <Settings className="size-4" />
          </Button>
        </div>
      </header>

      <div className="min-h-0 flex-1">
        {!vault ? (
          <Welcome />
        ) : (
          <ResizablePanelGroup orientation="horizontal">
            <ResizablePanel defaultSize="20" minSize="14" maxSize="32">
              <Floating>
                <AppSidebar />
              </Floating>
            </ResizablePanel>
            <ResizableHandle className="bg-transparent" withHandle />
            {section === "notes" ? (
              <>
                <ResizablePanel defaultSize={gitOpen ? "54" : "80"}>
                  <Floating className="bg-background">
                    <EditorPane />
                  </Floating>
                </ResizablePanel>
                {gitOpen && (
                  <>
                    <ResizableHandle className="bg-transparent" withHandle />
                    <ResizablePanel defaultSize="26" minSize="18" maxSize="40">
                      <Floating>
                        <GitPanel />
                      </Floating>
                    </ResizablePanel>
                  </>
                )}
              </>
            ) : (
              <ResizablePanel defaultSize="80">
                <Floating className="bg-background">
                  {section === "boards" ? (
                    <BoardView />
                  ) : section === "calendar" ? (
                    <CalendarView />
                  ) : (
                    <PomodoroView />
                  )}
                </Floating>
              </ResizablePanel>
            )}
          </ResizablePanelGroup>
        )}
      </div>

      <CommandPalette />
      <SettingsDialog />
      <MentionPreviewDialog />
      <PromptHost />
      <ConfirmDialog />
    </div>
  )
}

/** A detached, card-like wrapper that gives each panel its "floating" look. */
function Floating({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div className="h-full py-1 pl-1 pr-1">
      <div
        className={cn(
          "h-full overflow-hidden rounded-xl border bg-sidebar shadow-sm",
          className,
        )}
      >
        {children}
      </div>
    </div>
  )
}
