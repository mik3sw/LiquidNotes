import { useState } from "react"
import {
  ChevronDown,
  ChevronRight,
  FileText,
  Folder,
  FolderPlus,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"
import { deleteFolder } from "@/lib/api"
import type { TreeNode } from "@/lib/api"
import { useVault } from "@/store/vault"
import { useUI } from "@/store/ui"

const DND_MIME = "application/x-noteapp"

type DragPayload = { path: string; kind: "note" | "folder" }

// WKWebView (Tauri) does not reliably expose custom dataTransfer MIME types
// during drag, so we also stash the payload in a module variable. Same-document
// DnD makes this safe.
let currentDrag: DragPayload | null = null

function startDrag(e: React.DragEvent, payload: DragPayload) {
  currentDrag = payload
  try {
    e.dataTransfer.setData(DND_MIME, JSON.stringify(payload))
  } catch {
    /* some webviews reject custom MIME types; the module var covers us */
  }
  e.dataTransfer.effectAllowed = "move"
}

function readDrag(e: React.DragEvent): DragPayload | null {
  const raw = e.dataTransfer.getData(DND_MIME)
  if (raw) {
    try {
      return JSON.parse(raw) as DragPayload
    } catch {
      /* fall through to module var */
    }
  }
  return currentDrag
}

const isOurDrag = (e: React.DragEvent) =>
  currentDrag != null || e.dataTransfer.types.includes(DND_MIME)

export function NoteTree({ nodes }: { nodes: TreeNode[] }) {
  const moveItem = useVault((s) => s.moveItem)
  const [rootOver, setRootOver] = useState(false)

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setRootOver(false)
    const payload = readDrag(e)
    currentDrag = null
    if (payload) moveItem(payload.path, "notes", payload.kind === "folder")
  }

  return (
    <div
      onDragOver={(e) => {
        if (isOurDrag(e)) {
          e.preventDefault()
          e.dataTransfer.dropEffect = "move"
          setRootOver(true)
        }
      }}
      onDragLeave={() => setRootOver(false)}
      onDrop={onDrop}
      className={cn(
        "min-h-24 rounded-md",
        rootOver && "outline outline-2 outline-dashed outline-primary/40",
      )}
    >
      {nodes.length === 0 ? (
        <p className="px-3 py-2 text-xs text-muted-foreground">
          No notes yet. Create one with the + above or ⌘N. Drag notes and folders
          here to move them.
        </p>
      ) : (
        <ul className="flex flex-col">
          {nodes.map((node) => (
            <TreeItem key={node.path} node={node} depth={0} />
          ))}
        </ul>
      )}
    </div>
  )
}

function TreeItem({ node, depth }: { node: TreeNode; depth: number }) {
  if (node.kind === "folder") {
    return <FolderItem node={node} depth={depth} />
  }
  return <NoteItem node={node} depth={depth} />
}

function FolderItem({
  node,
  depth,
}: {
  node: Extract<TreeNode, { kind: "folder" }>
  depth: number
}) {
  const [open, setOpen] = useState(true)
  const [over, setOver] = useState(false)
  const ask = useUI((s) => s.ask)
  const confirm = useUI((s) => s.confirm)
  const { newNote, newFolder } = useVault()
  const removeFolder = useVault((s) => s.refreshTree)
  const moveItem = useVault((s) => s.moveItem)

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setOver(false)
    const payload = readDrag(e)
    currentDrag = null
    if (payload) moveItem(payload.path, node.path, payload.kind === "folder")
  }

  const addNote = async () => {
    const title = await ask({
      title: "New note",
      label: `In ${node.name}`,
      placeholder: "Title",
      confirmText: "Create",
    })
    if (title) await newNote(node.path, title)
  }
  const addFolder = async () => {
    const name = await ask({
      title: "New folder",
      label: `Inside ${node.name}`,
      placeholder: "Folder name",
      confirmText: "Create",
    })
    if (name) await newFolder(node.path, name)
  }
  const del = async () => {
    const ok = await confirm({
      title: `Delete "${node.name}"?`,
      description: "This deletes the folder and all the notes inside it. This can't be undone.",
    })
    if (ok) {
      await deleteFolder(node.path)
      await removeFolder()
    }
  }

  return (
    <li>
      <div
        draggable
        onDragStart={(e) => {
          e.stopPropagation()
          startDrag(e, { path: node.path, kind: "folder" })
        }}
        onDragEnd={() => {
          currentDrag = null
        }}
        onDragOver={(e) => {
          if (isOurDrag(e)) {
            e.preventDefault()
            e.stopPropagation()
            e.dataTransfer.dropEffect = "move"
            setOver(true)
          }
        }}
        onDragLeave={(e) => {
          e.stopPropagation()
          setOver(false)
        }}
        onDrop={onDrop}
        className={cn(
          "group flex items-center gap-1 rounded-md px-2 py-1 text-sm hover:bg-accent",
          over && "bg-primary/15 ring-1 ring-primary/40",
        )}
        style={{ paddingLeft: depth * 12 + 6 }}
      >
        <button
          className="flex flex-1 items-center gap-1.5 truncate text-left"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? (
            <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
          ) : (
            <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
          )}
          <Folder className="size-4 shrink-0 text-muted-foreground" />
          <span className="truncate">{node.name}</span>
        </button>
        <FolderMenu onAddNote={addNote} onAddFolder={addFolder} onDelete={del} />
      </div>
      {open && node.children.length > 0 && (
        <ul className="flex flex-col">
          {node.children.map((child) => (
            <TreeItem key={child.path} node={child} depth={depth + 1} />
          ))}
        </ul>
      )}
    </li>
  )
}

function FolderMenu({
  onAddNote,
  onAddFolder,
  onDelete,
}: {
  onAddNote: () => void
  onAddFolder: () => void
  onDelete: () => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex size-5 items-center justify-center rounded text-muted-foreground opacity-0 hover:bg-accent-foreground/10 group-hover:opacity-100 data-[popup-open]:opacity-100">
        <Plus className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuGroup>
          <DropdownMenuItem onClick={onAddNote}>
            <FileText data-icon="inline-start" />
            New note
          </DropdownMenuItem>
          <DropdownMenuItem onClick={onAddFolder}>
            <FolderPlus data-icon="inline-start" />
            New subfolder
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onClick={onDelete}>
            <Trash2 data-icon="inline-start" />
            Delete folder
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function NoteItem({
  node,
  depth,
}: {
  node: Extract<TreeNode, { kind: "note" }>
  depth: number
}) {
  const currentPath = useVault((s) => s.currentPath)
  const openNote = useVault((s) => s.openNote)
  const removeNote = useVault((s) => s.removeNote)
  const renameNote = useVault((s) => s.renameNote)
  const ask = useUI((s) => s.ask)
  const confirm = useUI((s) => s.confirm)
  const active = currentPath === node.path

  const rename = async () => {
    const title = await ask({
      title: "Rename note",
      placeholder: "New title",
      defaultValue: node.title,
      confirmText: "Rename",
    })
    if (title) await renameNote(node.path, title)
  }
  const del = async () => {
    const ok = await confirm({
      title: `Delete "${node.title}"?`,
      description: "This note will be permanently removed.",
    })
    if (ok) await removeNote(node.path)
  }

  return (
    <li>
      <div
        draggable
        onDragStart={(e) => {
          e.stopPropagation()
          startDrag(e, { path: node.path, kind: "note" })
        }}
        onDragEnd={() => {
          currentDrag = null
        }}
        className={cn(
          "group flex items-center gap-1 rounded-md px-2 py-1 text-sm hover:bg-accent",
          active && "bg-accent font-medium",
        )}
        style={{ paddingLeft: depth * 12 + 6 }}
      >
        <button
          className="flex flex-1 items-center gap-1.5 truncate text-left"
          onClick={() => openNote(node.path)}
        >
          <FileText className="size-4 shrink-0 text-muted-foreground" />
          <span className="truncate">{node.title}</span>
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger className="flex size-5 items-center justify-center rounded text-muted-foreground opacity-0 hover:bg-accent-foreground/10 group-hover:opacity-100 data-[popup-open]:opacity-100">
            <MoreHorizontal className="size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuGroup>
              <DropdownMenuItem onClick={rename}>
                <Pencil data-icon="inline-start" />
                Rename
              </DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onClick={del}>
                <Trash2 data-icon="inline-start" />
                Delete
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </li>
  )
}
