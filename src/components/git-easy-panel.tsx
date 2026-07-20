import { useState } from "react"
import {
  GitBranch,
  Save,
  Undo2,
  RotateCcw,
  GitMerge,
  Cloud,
  ArrowDown,
  ArrowUp,
  Plus,
  Check,
  CircleCheckBig,
  TriangleAlert,
  Settings2,
  ChevronsUpDown,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Separator } from "@/components/ui/separator"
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
import { describeChange } from "@/lib/git-display"
import type { GitCtx } from "@/components/git-panel"

const TONE: Record<string, { label: string; dot: string; text: string }> = {
  new: { label: "added", dot: "bg-emerald-500", text: "text-emerald-600 dark:text-emerald-400" },
  modified: { label: "edited", dot: "bg-amber-500", text: "text-amber-600 dark:text-amber-400" },
  deleted: { label: "removed", dot: "bg-rose-500", text: "text-rose-600 dark:text-rose-400" },
  renamed: { label: "renamed", dot: "bg-sky-500", text: "text-sky-600 dark:text-sky-400" },
  conflicted: { label: "conflict", dot: "bg-fuchsia-500", text: "text-fuchsia-600 dark:text-fuchsia-400" },
}

/** Simplified, plain-language git panel for the "Easy" tab. */
export function EasyView({ ctx }: { ctx: GitCtx }) {
  const {
    info,
    status,
    branches,
    log,
    busy,
    changedCount,
    run,
    checkout,
    merge,
    discardAll,
    discardFile,
    revert,
    openNewBranch,
    setSettingsOpen,
  } = ctx
  const [message, setMessage] = useState("")

  // One entry per changed file (prefer the working-tree status).
  const files = Array.from(
    status.reduce((m, s) => (m.has(s.path) ? m : m.set(s.path, s.status)), new Map<string, string>()),
  )
  const counts = files.reduce<Record<string, number>>((acc, [, st]) => {
    acc[st] = (acc[st] ?? 0) + 1
    return acc
  }, {})
  const others = branches.filter((b) => b !== info.branch)

  const save = async () => {
    if (!message.trim() || changedCount === 0) return
    await run(() => api.gitCommit(message), "Saved your work")
    setMessage("")
  }

  return (
    <div className="flex flex-col gap-4 p-4">
      {/* Which branch you're on */}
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
                <DropdownMenuItem key={b} onClick={() => checkout(b)}>
                  <GitBranch data-icon="inline-start" />
                  <span className="flex-1">{b}</span>
                  {b === info.branch && <Check className="size-4" />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={openNewBranch}>
              <Plus data-icon="inline-start" />
              New branch…
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <span className="text-xs text-muted-foreground">you're working here</span>
      </div>

      {/* Graphical status */}
      {changedCount === 0 ? (
        <div className="flex items-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
          <CircleCheckBig className="size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <div className="text-sm">
            <p className="font-medium">Everything is saved</p>
            <p className="text-xs text-muted-foreground">No changes waiting to be saved.</p>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
          <div className="flex items-center gap-3">
            <TriangleAlert className="size-5 shrink-0 text-amber-600 dark:text-amber-400" />
            <div className="text-sm">
              <p className="font-medium">
                {changedCount} unsaved change{changedCount === 1 ? "" : "s"}
              </p>
              <div className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs">
                {Object.entries(counts).map(([st, n]) => {
                  const t = TONE[st] ?? TONE.modified
                  return (
                    <span key={st} className="flex items-center gap-1">
                      <span className={cn("size-2 rounded-full", t.dot)} />
                      <span className={t.text}>
                        {n} {t.label}
                      </span>
                    </span>
                  )
                })}
              </div>
            </div>
          </div>
          <ul className="flex flex-col gap-0.5 pl-8">
            {files.slice(0, 6).map(([path, st]) => {
              const d = describeChange(path)
              const Icon = d.icon
              return (
                <li key={path} className="group flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span className={cn("size-1.5 shrink-0 rounded-full", (TONE[st] ?? TONE.modified).dot)} />
                  <Icon className="size-3 shrink-0 opacity-60" />
                  <span className={cn("truncate", d.friendly && "font-medium text-foreground")} title={path}>
                    {d.label}
                  </span>
                  <button
                    type="button"
                    title="Undo this change"
                    disabled={busy}
                    onClick={() => discardFile(path)}
                    className="ml-auto flex size-4 shrink-0 items-center justify-center rounded opacity-0 transition-opacity hover:bg-foreground/10 focus-visible:opacity-100 disabled:pointer-events-none group-hover:opacity-100"
                  >
                    <Undo2 className="size-3" />
                  </button>
                </li>
              )
            })}
            {files.length > 6 && (
              <li className="pl-3 text-xs text-muted-foreground">+{files.length - 6} more</li>
            )}
          </ul>
        </div>
      )}

      {/* Save your work */}
      <div className="flex flex-col gap-2">
        <Input
          value={message}
          placeholder="What did you change?"
          onChange={(e) => setMessage(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && save()}
        />
        <Button onClick={save} disabled={busy || !message.trim() || changedCount === 0}>
          <Save data-icon="inline-start" />
          Save my work
        </Button>
      </div>

      {/* Undo */}
      <div className="flex gap-2">
        <Button
          variant="outline"
          className="flex-1"
          disabled={busy || changedCount === 0}
          onClick={discardAll}
          title="Throw away edits since your last save"
        >
          <Undo2 data-icon="inline-start" />
          Undo changes
        </Button>
        <Button
          variant="outline"
          className="flex-1"
          disabled={busy || log.length === 0}
          onClick={() => log[0] && revert(log[0])}
          title="Reverse your most recent save"
        >
          <RotateCcw data-icon="inline-start" />
          Undo last save
        </Button>
      </div>

      <Separator />

      {/* Combine another branch */}
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">Combine work from another branch</span>
        <DropdownMenu>
          <DropdownMenuTrigger
            disabled={busy || others.length === 0}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-sm hover:bg-accent disabled:pointer-events-none disabled:opacity-50"
          >
            <GitMerge className="size-4" />
            {others.length === 0 ? "No other branches" : "Merge a branch into this one"}
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {others.map((b) => (
              <DropdownMenuItem key={b} onClick={() => merge(b)}>
                <GitMerge data-icon="inline-start" />
                {b}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <Separator />

      {/* Cloud backup */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Cloud className="size-3.5 shrink-0" />
          <span className="truncate">{info.remote ? "Backed up online" : "No cloud backup set up"}</span>
        </div>
        {info.remote ? (
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" disabled={busy} onClick={() => run(api.gitPull)} title="Download the latest online version">
              <ArrowDown data-icon="inline-start" />
              Get latest
            </Button>
            <Button variant="outline" className="flex-1" disabled={busy} onClick={() => run(api.gitPush)} title="Upload your saved work online">
              <ArrowUp data-icon="inline-start" />
              Back up
            </Button>
          </div>
        ) : (
          <Button variant="outline" size="sm" onClick={() => setSettingsOpen(true)}>
            <Settings2 data-icon="inline-start" />
            Set up cloud backup…
          </Button>
        )}
      </div>
    </div>
  )
}
