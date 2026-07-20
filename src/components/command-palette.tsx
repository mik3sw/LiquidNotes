import { useEffect, useMemo, useState } from "react"
import { FileText } from "lucide-react"
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import * as api from "@/lib/api"
import type { SearchHit } from "@/lib/api"
import { getCommands, matchesCommand, type Command as Cmd } from "@/lib/commands"
import { useVault } from "@/store/vault"
import { useUI } from "@/store/ui"
import { toast } from "sonner"

export function CommandPalette() {
  const open = useUI((s) => s.paletteOpen)
  const setOpen = useUI((s) => s.setPaletteOpen)
  const openNote = useVault((s) => s.openNote)
  const [query, setQuery] = useState("")
  const [hits, setHits] = useState<SearchHit[]>([])

  // A leading ">" scopes the palette to commands only (à la VS Code).
  const commandOnly = query.startsWith(">")
  const term = commandOnly ? query.slice(1).trim() : query.trim()

  useEffect(() => {
    if (!open) {
      setQuery("")
      setHits([])
    }
  }, [open])

  // Note full-text search — skipped in command-only mode.
  useEffect(() => {
    if (!open || commandOnly || !term) {
      setHits([])
      return
    }
    const t = window.setTimeout(async () => {
      try {
        setHits(await api.searchNotes(term))
      } catch (e) {
        toast.error(String(e))
      }
    }, 150)
    return () => window.clearTimeout(t)
  }, [term, commandOnly, open])

  const commands = useMemo(() => {
    if (!open) return []
    return getCommands(commandOnly ? term : query.trim()).filter((c) =>
      matchesCommand(c, term),
    )
  }, [open, term, commandOnly, query])

  const grouped = useMemo(() => {
    const map = new Map<string, Cmd[]>()
    for (const c of commands) {
      const list = map.get(c.group) ?? []
      list.push(c)
      map.set(c.group, list)
    }
    return [...map.entries()]
  }, [commands])

  const pickNote = (path: string) => {
    setOpen(false)
    openNote(path)
  }

  const runCommand = (cmd: Cmd) => {
    setOpen(false)
    void cmd.run()
  }

  return (
    <CommandDialog open={open} onOpenChange={setOpen}>
      <Command shouldFilter={false}>
        <CommandInput
          placeholder="Search notes or type a command… (prefix with > for commands)"
          value={query}
          onValueChange={setQuery}
        />
        <CommandList>
          <CommandEmpty>No matches.</CommandEmpty>

          {hits.length > 0 && (
            <CommandGroup heading="Notes">
              {hits.map((h) => (
                <CommandItem
                  key={h.path}
                  value={`note:${h.path}`}
                  onSelect={() => pickNote(h.path)}
                >
                  <FileText data-icon="inline-start" />
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate">{h.title}</span>
                    <span
                      className="truncate text-xs text-muted-foreground [&_mark]:bg-transparent [&_mark]:font-medium [&_mark]:text-foreground"
                      dangerouslySetInnerHTML={{ __html: h.snippet }}
                    />
                  </div>
                </CommandItem>
              ))}
            </CommandGroup>
          )}

          {grouped.map(([group, items]) => (
            <CommandGroup key={group} heading={group}>
              {items.map((cmd) => {
                const Icon = cmd.icon
                return (
                  <CommandItem
                    key={cmd.id}
                    value={`cmd:${cmd.id}`}
                    onSelect={() => runCommand(cmd)}
                  >
                    <Icon data-icon="inline-start" />
                    {cmd.title}
                  </CommandItem>
                )
              })}
            </CommandGroup>
          ))}
        </CommandList>
      </Command>
    </CommandDialog>
  )
}
