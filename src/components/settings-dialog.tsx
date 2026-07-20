import { useCallback, useEffect, useState } from "react"
import {
  Sun,
  Moon,
  Monitor,
  Palette,
  Cloud,
  KeyRound,
  Check,
  GitBranch,
  Wand2,
  Code2,
} from "lucide-react"
import { toast } from "sonner"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import * as api from "@/lib/api"
import type { GitInfo } from "@/lib/api"
import { useTheme, type Theme } from "@/store/theme"
import { usePrefs, type GitMode } from "@/store/prefs"
import { useUI } from "@/store/ui"

/** Notify the source-control panel that remote/token config changed. */
function notifyGitConfigChanged() {
  window.dispatchEvent(new Event("git-config-changed"))
}

function hostOf(url: string | null): string | null {
  if (!url) return null
  const m = url.match(/(?:https?:\/\/|git@|ssh:\/\/)(?:[^@/]+@)?([^/:]+)/)
  return m ? m[1] : null
}

const THEMES: { value: Theme; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
]

function AppearanceTab() {
  const theme = useTheme((s) => s.theme)
  const setTheme = useTheme((s) => s.setTheme)

  return (
    <section className="flex flex-col gap-3">
      <div>
        <h3 className="text-sm font-medium">Theme</h3>
        <p className="text-xs text-muted-foreground">
          Choose how LiquidNotes looks, or follow your operating system.
        </p>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {THEMES.map((o) => (
          <button
            key={o.value}
            onClick={() => setTheme(o.value)}
            data-active={theme === o.value}
            className={cn(
              "flex flex-col items-center gap-1.5 rounded-lg border p-3 text-xs transition-colors hover:bg-accent",
              "data-[active=true]:border-primary data-[active=true]:bg-primary/5",
            )}
          >
            <o.icon className="size-4" />
            {o.label}
            {theme === o.value && <Check className="size-3 text-primary" />}
          </button>
        ))}
      </div>
    </section>
  )
}

const GIT_MODES: { value: GitMode; label: string; icon: typeof Sun; hint: string }[] = [
  { value: "easy", label: "Easy", icon: Wand2, hint: "Plain-language: save, undo, branches" },
  { value: "dev", label: "Dev", icon: Code2, hint: "Full staging, commits & history" },
]

function PanelStyleSection() {
  const gitMode = usePrefs((s) => s.gitMode)
  const setGitMode = usePrefs((s) => s.setGitMode)
  return (
    <section className="flex flex-col gap-2">
      <div>
        <h3 className="text-sm font-medium">Source control panel</h3>
        <p className="text-xs text-muted-foreground">
          How the git sidebar looks — a simple guided view, or the full developer controls.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {GIT_MODES.map((o) => (
          <button
            key={o.value}
            onClick={() => setGitMode(o.value)}
            data-active={gitMode === o.value}
            className={cn(
              "flex flex-col items-start gap-1 rounded-lg border p-3 text-left transition-colors hover:bg-accent",
              "data-[active=true]:border-primary data-[active=true]:bg-primary/5",
            )}
          >
            <span className="flex items-center gap-1.5 text-sm font-medium">
              <o.icon className="size-4" />
              {o.label}
              {gitMode === o.value && <Check className="size-3 text-primary" />}
            </span>
            <span className="text-xs text-muted-foreground">{o.hint}</span>
          </button>
        ))}
      </div>
    </section>
  )
}

function GitTab() {
  const [info, setInfo] = useState<GitInfo | null>(null)
  const [remote, setRemote] = useState("")
  const [token, setToken] = useState("")
  const [hasToken, setHasToken] = useState(false)
  const [busy, setBusy] = useState(false)

  const host = hostOf(info?.remote ?? remote)

  const load = useCallback(async () => {
    try {
      const gi = await api.gitInfo()
      setInfo(gi)
      setRemote(gi.remote ?? "")
      const h = hostOf(gi.remote)
      setHasToken(h ? await api.gitHasToken(h) : false)
    } catch (e) {
      toast.error(String(e))
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const saveRemote = async () => {
    setBusy(true)
    try {
      await api.gitSetRemote(remote.trim())
      notifyGitConfigChanged()
      toast.success("Remote saved")
      await load()
    } catch (e) {
      toast.error(String(e))
    } finally {
      setBusy(false)
    }
  }

  const saveToken = async () => {
    if (!host || !token.trim()) return
    setBusy(true)
    try {
      await api.gitSetToken(host, token.trim())
      notifyGitConfigChanged()
      toast.success("Token saved to keychain")
      setToken("")
      setHasToken(true)
    } catch (e) {
      toast.error(String(e))
    } finally {
      setBusy(false)
    }
  }

  if (info && !info.is_repo) {
    return (
      <div className="flex flex-col gap-6">
        <PanelStyleSection />
        <div className="flex items-start gap-2 rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
          <GitBranch className="mt-0.5 size-4 shrink-0" />
          <p>
            This vault is not a git repository yet. Initialize it from the Source
            Control panel to configure a remote and sync.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <PanelStyleSection />

      {/* Remote */}
      <section className="flex flex-col gap-2">
        <div>
          <h3 className="flex items-center gap-1.5 text-sm font-medium">
            <Cloud className="size-4 text-muted-foreground" />
            Remote
          </h3>
          <p className="text-xs text-muted-foreground">
            GitHub or any self-hosted git URL used for push and pull.
          </p>
        </div>
        <div className="flex gap-2">
          <Input
            value={remote}
            placeholder="https://github.com/user/notes.git"
            onChange={(e) => setRemote(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && saveRemote()}
          />
          <Button
            onClick={saveRemote}
            disabled={busy || remote.trim() === (info?.remote ?? "")}
          >
            Save
          </Button>
        </div>
      </section>

      {/* Access token */}
      <section className="flex flex-col gap-2">
        <div>
          <h3 className="flex items-center gap-1.5 text-sm font-medium">
            <KeyRound className="size-4 text-muted-foreground" />
            Access token
            {hasToken && (
              <Badge variant="outline" className="ml-1 text-[10px]">
                <Check className="size-2.5" data-icon="inline-start" />
                Saved{host ? ` · ${host}` : ""}
              </Badge>
            )}
          </h3>
          <p className="text-xs text-muted-foreground">
            Stored securely in your OS keychain, never in the vault.
            {host ? ` For ${host}.` : " Set a remote first."}
          </p>
        </div>
        <div className="flex gap-2">
          <Input
            type="password"
            value={token}
            placeholder="ghp_…"
            disabled={!host}
            onChange={(e) => setToken(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && saveToken()}
          />
          <Button onClick={saveToken} disabled={busy || !host || !token.trim()}>
            Save
          </Button>
        </div>
      </section>
    </div>
  )
}

export function SettingsDialog() {
  const open = useUI((s) => s.settingsOpen)
  const setOpen = useUI((s) => s.setSettingsOpen)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-lg sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Settings</DialogTitle>
          <DialogDescription>
            Appearance and git configuration for LiquidNotes.
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="appearance" orientation="vertical" className="mt-1">
          <TabsList variant="line" className="min-w-32">
            <TabsTrigger value="appearance">
              <Palette data-icon="inline-start" />
              Appearance
            </TabsTrigger>
            <TabsTrigger value="git">
              <Cloud data-icon="inline-start" />
              Git &amp; Sync
            </TabsTrigger>
          </TabsList>
          <div className="min-h-56 flex-1 pl-2">
            <TabsContent value="appearance">
              <AppearanceTab />
            </TabsContent>
            <TabsContent value="git">
              <GitTab />
            </TabsContent>
          </div>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}
