import { create } from "zustand"

interface PromptOptions {
  title: string
  label?: string
  placeholder?: string
  defaultValue?: string
  confirmText?: string
}

interface ConfirmOptions {
  title: string
  description?: string
  confirmText?: string
  /** Destructive actions get a red trash treatment; defaults to true. Pass
   *  false for neutral confirmations (e.g. merge). */
  destructive?: boolean
}

export type Section = "notes" | "boards" | "calendar" | "pomodoro"

/** The kinds of things an `@`-mention can point at. */
export type MentionKind = "note" | "board" | "task" | "event"

/** What the mention preview dialog is currently showing. `ref` is a vault path
 *  for notes, or an id for boards/tasks/events. */
export interface PreviewTarget {
  kind: MentionKind
  ref: string
}

interface UIStore {
  prompt: (PromptOptions & { open: boolean }) | null
  resolver: ((value: string | null) => void) | null
  confirmState: (ConfirmOptions & { open: boolean }) | null
  confirmResolver: ((value: boolean) => void) | null
  paletteOpen: boolean
  settingsOpen: boolean
  gitOpen: boolean
  section: Section
  /** What the read-only mention preview dialog is showing, or null if closed. */
  preview: PreviewTarget | null

  ask: (options: PromptOptions) => Promise<string | null>
  resolvePrompt: (value: string | null) => void
  /** Ask for a yes/no confirmation (destructive). Resolves true on confirm. */
  confirm: (options: ConfirmOptions) => Promise<boolean>
  resolveConfirm: (value: boolean) => void
  setPaletteOpen: (open: boolean) => void
  setSettingsOpen: (open: boolean) => void
  setGitOpen: (open: boolean) => void
  toggleGit: () => void
  setSection: (section: Section) => void
  openPreview: (target: PreviewTarget) => void
  closePreview: () => void
}

export const useUI = create<UIStore>((set, get) => ({
  prompt: null,
  resolver: null,
  confirmState: null,
  confirmResolver: null,
  paletteOpen: false,
  settingsOpen: false,
  gitOpen: true,
  section: "notes",
  preview: null,

  ask: (options) =>
    new Promise<string | null>((resolve) => {
      set({ prompt: { ...options, open: true }, resolver: resolve })
    }),

  resolvePrompt: (value) => {
    get().resolver?.(value)
    set({ prompt: null, resolver: null })
  },

  confirm: (options) =>
    new Promise<boolean>((resolve) => {
      set({ confirmState: { ...options, open: true }, confirmResolver: resolve })
    }),

  resolveConfirm: (value) => {
    get().confirmResolver?.(value)
    set({ confirmState: null, confirmResolver: null })
  },

  setPaletteOpen: (open) => set({ paletteOpen: open }),

  setSettingsOpen: (open) => set({ settingsOpen: open }),

  setGitOpen: (open) => set({ gitOpen: open }),

  toggleGit: () => set((s) => ({ gitOpen: !s.gitOpen })),

  setSection: (section) => set({ section }),

  openPreview: (target) => set({ preview: target }),

  closePreview: () => set({ preview: null }),
}))
