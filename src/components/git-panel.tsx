import { useCallback, useEffect, useState } from "react"
import {
  GitBranch,
  GitCommitVertical,
  GitMerge,
  RefreshCw,
  ArrowUp,
  ArrowDown,
  Plus,
  Minus,
  Settings2,
  Cloud,
  Tag,
  ChevronsUpDown,
  History,
} from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Separator } from "@/components/ui/separator"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"
import * as api from "@/lib/api"
import type { CommitInfo, GitInfo, StatusEntry } from "@/lib/api"
import { useUI } from "@/store/ui"

function statusStyle(s: string): { letter: string; cls: string; dot: string } {
  switch (s) {
    case "new":
      return { letter: "A", cls: "text-emerald-600 dark:text-emerald-400 border-emerald-500/40 bg-emerald-500/10", dot: "bg-emerald-500" }
    case "modified":
      return { letter: "M", cls: "text-amber-600 dark:text-amber-400 border-amber-500/40 bg-amber-500/10", dot: "bg-amber-500" }
    case "deleted":
      return { letter: "D", cls: "text-rose-600 dark:text-rose-400 border-rose-500/40 bg-rose-500/10", dot: "bg-rose-500" }
    case "renamed":
      return { letter: "R", cls: "text-sky-600 dark:text-sky-400 border-sky-500/40 bg-sky-500/10", dot: "bg-sky-500" }
    case "conflicted":
      return { letter: "!", cls: "text-fuchsia-600 dark:text-fuchsia-400 border-fuchsia-500/40 bg-fuchsia-500/10", dot: "bg-fuchsia-500" }
    default:
      return { letter: "•", cls: "text-muted-foreground border-border bg-muted", dot: "bg-muted-foreground" }
  }
}

function relativeTime(sec: number): string {
  const d = Date.now() / 1000 - sec
  if (d < 60) return "just now"
  if (d < 3600) return `${Math.floor(d / 60)}m ago`
  if (d < 86400) return `${Math.floor(d / 3600)}h ago`
  if (d < 604800) return `${Math.floor(d / 86400)}d ago`
  return new Date(sec * 1000).toLocaleDateString()
}

function RefChip({ name, current }: { name: string; current: boolean }) {
  const remote = name.includes("/")
  const cls = current
    ? "bg-primary/15 text-primary border-primary/30"
    : remote
      ? "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/30"
      : "bg-violet-500/10 text-violet-600 dark:text-violet-400 border-violet-500/30"
  const Icon = remote ? Cloud : current ? GitBranch : Tag
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-medium", cls)}>
      <Icon className="size-2.5" />
      {name}
    </span>
  )
}

function FileSection({
  title,
  count,
  entries,
  onBulk,
  bulkLabel,
  rowAction,
  disabled,
}: {
  title: string
  count: number
  entries: StatusEntry[]
  onBulk: () => void
  bulkLabel: string
  rowAction: {
    icon: typeof Plus
    title: string
    onClick: (path: string) => void
  }
  disabled: boolean
}) {
  const ActionIcon = rowAction.icon
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between px-0.5">
        <span className="text-xs font-medium text-muted-foreground">
          {title} · {count}
        </span>
        <Button
          variant="ghost"
          size="sm"
          className="h-6 px-2 text-xs"
          onClick={onBulk}
          disabled={disabled}
        >
          {bulkLabel}
        </Button>
      </div>
      <ul className="flex flex-col gap-1">
        {entries.map((s) => {
          const st = statusStyle(s.status)
          return (
            <li
              key={s.path}
              className={cn(
                "group flex items-center gap-2 rounded-md border px-2 py-1 text-xs",
                st.cls,
              )}
            >
              <span className="flex size-4 shrink-0 items-center justify-center rounded font-mono font-bold">
                {st.letter}
              </span>
              <span className="truncate text-foreground/80">{s.path}</span>
              <button
                type="button"
                title={rowAction.title}
                aria-label={`${rowAction.title} ${s.path}`}
                disabled={disabled}
                onClick={() => rowAction.onClick(s.path)}
                className="ml-auto flex size-5 shrink-0 items-center justify-center rounded opacity-0 transition-opacity hover:bg-foreground/10 focus-visible:opacity-100 disabled:pointer-events-none group-hover:opacity-100"
              >
                <ActionIcon className="size-3.5" />
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export function GitPanel() {
  const ask = useUI((s) => s.ask)
  const setSettingsOpen = useUI((s) => s.setSettingsOpen)
  const [info, setInfo] = useState<GitInfo | null>(null)
  const [status, setStatus] = useState<StatusEntry[]>([])
  const [branches, setBranches] = useState<string[]>([])
  const [log, setLog] = useState<CommitInfo[]>([])
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)

  const refresh = useCallback(async () => {
    try {
      const gi = await api.gitInfo()
      setInfo(gi)
      if (gi.is_repo) {
        const [st, br, lg] = await Promise.all([
          api.gitStatus(),
          api.gitListBranches(),
          api.gitLog(30),
        ])
        setStatus(st)
        setBranches(br)
        setLog(lg)
      } else {
        setStatus([])
        setBranches([])
        setLog([])
      }
    } catch (e) {
      toast.error(String(e))
    }
  }, [])

  useEffect(() => {
    refresh()
    const offVault = api.onVaultChanged(() => refresh())
    // Remote/token are configured in Settings; refresh when they change.
    const onConfig = () => refresh()
    window.addEventListener("git-config-changed", onConfig)
    return () => {
      offVault()
      window.removeEventListener("git-config-changed", onConfig)
    }
  }, [refresh])

  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    setBusy(true)
    try {
      const r = await fn()
      if (ok) toast.success(ok)
      else if (typeof r === "string") toast.success(r)
      await refresh()
    } catch (e) {
      toast.error(String(e))
    } finally {
      setBusy(false)
    }
  }

  if (!info) {
    return <div className="p-4 text-sm text-muted-foreground">Loading…</div>
  }

  if (!info.is_repo) {
    return (
      <div className="flex flex-col gap-3 p-4">
        <p className="text-sm text-muted-foreground">
          This vault is not a git repository yet. Initialize it to enable version
          history, branches and sync.
        </p>
        <Button onClick={() => run(api.gitInit, "Initialized git repository")}>
          <GitBranch data-icon="inline-start" />
          Initialize repository
        </Button>
      </div>
    )
  }

  const staged = status.filter((s) => s.staged)
  const unstaged = status.filter((s) => !s.staged)
  const changedCount = new Set(status.map((s) => s.path)).size

  const stageAll = () => run(() => api.gitStage(unstaged.map((s) => s.path)))
  const unstageAll = () => run(() => api.gitUnstage(staged.map((s) => s.path)))
  const stageOne = (path: string) => run(() => api.gitStage([path]))
  const unstageOne = (path: string) => run(() => api.gitUnstage([path]))

  const commit = async () => {
    if (!message.trim()) return
    // Commit what's staged; if nothing is staged, stage everything first.
    if (staged.length > 0) {
      await run(() => api.gitCommitStaged(message), "Committed")
    } else if (unstaged.length > 0) {
      await run(
        () =>
          api
            .gitStage(unstaged.map((s) => s.path))
            .then(() => api.gitCommitStaged(message)),
        "Committed",
      )
    }
    setMessage("")
  }

  const createBranch = async () => {
    const name = await ask({ title: "New branch", placeholder: "feature/my-branch", confirmText: "Create" })
    if (name) await run(() => api.gitCreateBranch(name).then(() => api.gitCheckout(name)), `Switched to ${name}`)
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-2">
          <Cloud className="size-4 text-primary" />
          <span className="text-sm font-medium">Source control</span>
        </div>
        <Button variant="ghost" size="icon" onClick={refresh} disabled={busy}>
          <RefreshCw className="size-4" />
        </Button>
      </div>
      <Separator />

      <ScrollArea className="min-h-0 flex-1">
        <div className="flex flex-col gap-4 p-4">
          {/* Branch + change count */}
          <div className="flex items-center justify-between gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 text-sm font-medium text-primary hover:bg-primary/15">
                <GitBranch className="size-3.5" />
                {info.branch ?? "—"}
                <ChevronsUpDown className="size-3 opacity-70" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                <DropdownMenuGroup>
                  {branches.map((b) => (
                    <DropdownMenuItem key={b} onClick={() => run(() => api.gitCheckout(b), `Switched to ${b}`)}>
                      <GitBranch data-icon="inline-start" />
                      <span className="flex-1">{b}</span>
                      {b === info.branch && <span className="size-1.5 rounded-full bg-primary" />}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={createBranch}>
                  <Plus data-icon="inline-start" />
                  New branch…
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-xs font-medium",
                changedCount ? "bg-amber-500/15 text-amber-600 dark:text-amber-400" : "bg-muted text-muted-foreground",
              )}
            >
              {changedCount} changed
            </span>
          </div>

          {/* Commit box */}
          <div className="flex flex-col gap-2">
            <Input
              value={message}
              placeholder="Commit message"
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && commit()}
            />
            <Button
              onClick={commit}
              disabled={busy || !message.trim() || changedCount === 0}
            >
              <GitCommitVertical data-icon="inline-start" />
              {staged.length > 0
                ? `Commit ${staged.length} staged`
                : "Stage all & commit"}
            </Button>
          </div>

          {/* Staged changes */}
          {staged.length > 0 && (
            <FileSection
              title="Staged Changes"
              count={staged.length}
              entries={staged}
              onBulk={unstageAll}
              bulkLabel="Unstage all"
              rowAction={{ icon: Minus, title: "Unstage", onClick: unstageOne }}
              disabled={busy}
            />
          )}

          {/* Unstaged changes */}
          {unstaged.length > 0 && (
            <FileSection
              title="Changes"
              count={unstaged.length}
              entries={unstaged}
              onBulk={stageAll}
              bulkLabel="Stage all"
              rowAction={{ icon: Plus, title: "Stage", onClick: stageOne }}
              disabled={busy}
            />
          )}

          <Separator />

          {/* Sync */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Cloud className="size-3.5 shrink-0" />
              <span className="truncate">{info.remote ?? "No remote configured"}</span>
            </div>
            {info.remote ? (
              <div className="flex gap-2">
                <Button variant="outline" className="flex-1" disabled={busy} onClick={() => run(api.gitPull)}>
                  <ArrowDown data-icon="inline-start" />
                  Pull
                </Button>
                <Button variant="outline" className="flex-1" disabled={busy} onClick={() => run(api.gitPush)}>
                  <ArrowUp data-icon="inline-start" />
                  Push
                </Button>
              </div>
            ) : (
              <Button variant="outline" size="sm" onClick={() => setSettingsOpen(true)}>
                <Settings2 data-icon="inline-start" />
                Configure remote in Settings…
              </Button>
            )}
          </div>

          <Separator />

          {/* History graph */}
          <div className="flex flex-col gap-1">
            <div className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <History className="size-3.5" />
              History
            </div>
            {log.length === 0 ? (
              <p className="text-xs text-muted-foreground">No commits yet.</p>
            ) : (
              <ul className="flex flex-col">
                {log.map((c, i) => {
                  const isMerge = c.parents.length > 1
                  const isHead = i === 0
                  return (
                    <li key={c.id} className="flex gap-2.5">
                      {/* graph rail */}
                      <div className="relative flex w-4 shrink-0 justify-center">
                        <span className="absolute inset-y-0 w-px bg-border" />
                        <span
                          className={cn(
                            "relative mt-1.5 size-3 rounded-full ring-2 ring-background",
                            isMerge
                              ? "bg-background ring-fuchsia-500"
                              : isHead
                                ? "bg-primary"
                                : "bg-sky-500",
                          )}
                        >
                          {isMerge && (
                            <GitMerge className="absolute -left-0.5 -top-0.5 size-4 text-fuchsia-500" />
                          )}
                        </span>
                      </div>
                      {/* commit body */}
                      <div className="min-w-0 flex-1 pb-3">
                        <p className="truncate text-xs font-medium text-foreground">{c.summary}</p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                          {c.refs.map((r) => (
                            <RefChip key={r} name={r} current={r === info.branch} />
                          ))}
                          <span className="font-mono text-[10px] text-muted-foreground">{c.short_id}</span>
                          <span className="text-[10px] text-muted-foreground">· {c.author}</span>
                          <span className="text-[10px] text-muted-foreground">· {relativeTime(c.time)}</span>
                        </div>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </div>
      </ScrollArea>
    </div>
  )
}
