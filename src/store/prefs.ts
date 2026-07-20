import { create } from "zustand"

/** How the Source Control panel is presented. */
export type GitMode = "easy" | "dev"

const GIT_MODE_KEY = "liquidnotes-git-mode"

interface PrefsStore {
  gitMode: GitMode
  setGitMode: (mode: GitMode) => void
}

/** Small localStorage-backed store for UI preferences (same lightweight pattern
 *  as `store/theme.ts`). */
export const usePrefs = create<PrefsStore>((set) => ({
  gitMode: (localStorage.getItem(GIT_MODE_KEY) as GitMode | null) ?? "easy",
  setGitMode: (mode) => {
    localStorage.setItem(GIT_MODE_KEY, mode)
    set({ gitMode: mode })
  },
}))
