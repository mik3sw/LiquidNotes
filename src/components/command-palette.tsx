import { useEffect, useState } from "react"
import { FileText, FilePlus, RefreshCw } from "lucide-react"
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
import { useVault } from "@/store/vault"
import { useUI } from "@/store/ui"
import { toast } from "sonner"

export function CommandPalette() {
  const open = useUI((s) => s.paletteOpen)
  const setOpen = useUI((s) => s.setPaletteOpen)
  const ask = useUI((s) => s.ask)
  const openNote = useVault((s) => s.openNote)
  const newNote = useVault((s) => s.newNote)
  const [query, setQuery] = useState("")
  const [hits, setHits] = useState<SearchHit[]>([])

  useEffect(() => {
    if (!open) {
      setQuery("")
      setHits([])
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const q = query.trim()
    if (!q) {
      setHits([])
      return
    }
    const t = window.setTimeout(async () => {
      try {
        setHits(await api.searchNotes(q))
      } catch (e) {
        toast.error(String(e))
      }
    }, 150)
    return () => window.clearTimeout(t)
  }, [query, open])

  const pick = (path: string) => {
    setOpen(false)
    openNote(path)
  }

  const create = async () => {
    setOpen(false)
    const title = await ask({
      title: "New note",
      placeholder: "Title",
      defaultValue: query,
      confirmText: "Create",
    })
    if (title) await newNote("notes", title)
  }

  return (
    <CommandDialog open={open} onOpenChange={setOpen}>
      <Command shouldFilter={false}>
        <CommandInput
          placeholder="Search notes or run a command…"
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
                  value={h.path}
                  onSelect={() => pick(h.path)}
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
          <CommandGroup heading="Actions">
            <CommandItem value="__new" onSelect={create}>
              <FilePlus data-icon="inline-start" />
              Create new note{query ? ` "${query}"` : ""}
            </CommandItem>
            <CommandItem
              value="__reindex"
              onSelect={() => {
                setOpen(false)
                api.reindexVault().then(() => toast.success("Reindexed"))
              }}
            >
              <RefreshCw data-icon="inline-start" />
              Rebuild search index
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </Command>
    </CommandDialog>
  )
}
