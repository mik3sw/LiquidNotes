import { create } from "zustand"
import { open as openDialog } from "@tauri-apps/plugin-dialog"
import { toast } from "sonner"
import * as api from "@/lib/api"
import type { Note, TreeNode, VaultInfo } from "@/lib/api"

interface VaultStore {
  vault: VaultInfo | null
  tree: TreeNode[]
  currentPath: string | null
  note: Note | null
  body: string
  dirty: boolean
  loading: boolean

  bootstrap: () => Promise<void>
  pickAndCreateVault: () => Promise<void>
  pickAndOpenVault: () => Promise<void>
  switchVault: (path: string) => Promise<void>
  refreshTree: () => Promise<void>
  openNote: (path: string) => Promise<void>
  setBody: (body: string) => void
  save: () => Promise<void>
  newNote: (folder: string, title: string) => Promise<void>
  newFolder: (parent: string, name: string) => Promise<void>
  removeNote: (path: string) => Promise<void>
  renameNote: (path: string, title: string) => Promise<void>
  moveItem: (srcPath: string, destFolder: string, isFolder: boolean) => Promise<void>
}

const parentOf = (p: string) => p.split("/").slice(0, -1).join("/")
const nameOf = (p: string) => p.split("/").slice(-1)[0]

async function afterOpen(set: any, get: any, vault: VaultInfo) {
  set({ vault, currentPath: null, note: null, body: "", dirty: false })
  await get().refreshTree()
}

export const useVault = create<VaultStore>((set, get) => ({
  vault: null,
  tree: [],
  currentPath: null,
  note: null,
  body: "",
  dirty: false,
  loading: false,

  bootstrap: async () => {
    set({ loading: true })
    try {
      // Re-open whatever is already open, else the last-used vault.
      const vault = (await api.getOpenVault()) ?? (await api.openLastVault())
      if (vault) await afterOpen(set, get, vault)
    } catch (e) {
      toast.error(String(e))
    } finally {
      set({ loading: false })
    }
  },

  pickAndCreateVault: async () => {
    const dir = await openDialog({ directory: true, title: "Choose a folder for the new vault" })
    if (!dir || typeof dir !== "string") return
    try {
      const vault = await api.createVault(dir)
      await afterOpen(set, get, vault)
      toast.success(`Vault "${vault.name}" created`)
    } catch (e) {
      toast.error(String(e))
    }
  },

  pickAndOpenVault: async () => {
    const dir = await openDialog({ directory: true, title: "Open an existing vault" })
    if (!dir || typeof dir !== "string") return
    await get().switchVault(dir)
  },

  switchVault: async (path: string) => {
    try {
      const vault = await api.openVault(path)
      await afterOpen(set, get, vault)
    } catch (e) {
      toast.error(String(e))
    }
  },

  refreshTree: async () => {
    try {
      set({ tree: await api.vaultTree() })
    } catch (e) {
      toast.error(String(e))
    }
  },

  openNote: async (path: string) => {
    if (get().dirty) await get().save()
    try {
      const note = await api.readNote(path)
      set({ note, body: note.body, currentPath: path, dirty: false })
    } catch (e) {
      toast.error(String(e))
    }
  },

  setBody: (body: string) => set({ body, dirty: true }),

  save: async () => {
    const { currentPath, body, dirty } = get()
    if (!currentPath || !dirty) return
    try {
      const note = await api.writeNote(currentPath, body)
      set({ note, dirty: false })
    } catch (e) {
      toast.error(String(e))
    }
  },

  newNote: async (folder: string, title: string) => {
    try {
      const note = await api.createNote(folder, title)
      await get().refreshTree()
      set({ note, body: note.body, currentPath: note.path, dirty: false })
    } catch (e) {
      toast.error(String(e))
    }
  },

  newFolder: async (parent: string, name: string) => {
    const path = parent ? `${parent}/${name}` : `notes/${name}`
    try {
      await api.createFolder(path)
      await get().refreshTree()
    } catch (e) {
      toast.error(String(e))
    }
  },

  removeNote: async (path: string) => {
    try {
      await api.deleteNote(path)
      if (get().currentPath === path) {
        set({ currentPath: null, note: null, body: "", dirty: false })
      }
      await get().refreshTree()
    } catch (e) {
      toast.error(String(e))
    }
  },

  renameNote: async (path: string, title: string) => {
    try {
      const note = await api.renameNote(path, title)
      if (get().currentPath === path) set({ note })
      await get().refreshTree()
    } catch (e) {
      toast.error(String(e))
    }
  },

  moveItem: async (srcPath: string, destFolder: string, isFolder: boolean) => {
    // No-op if already in the target folder.
    if (parentOf(srcPath) === destFolder) return
    // A folder cannot be moved into itself or one of its descendants.
    if (isFolder && (destFolder === srcPath || destFolder.startsWith(srcPath + "/"))) {
      return
    }
    const dest = `${destFolder}/${nameOf(srcPath)}`
    try {
      const newPath = isFolder
        ? await api.moveFolder(srcPath, dest)
        : await api.moveNote(srcPath, dest)

      // Keep the open note pointed at its new location.
      const { currentPath } = get()
      if (currentPath) {
        if (!isFolder && currentPath === srcPath) {
          set({ currentPath: newPath })
        } else if (isFolder && currentPath.startsWith(srcPath + "/")) {
          set({ currentPath: currentPath.replace(srcPath, newPath) })
        }
      }
      await get().refreshTree()
    } catch (e) {
      toast.error(String(e))
    }
  },
}))
