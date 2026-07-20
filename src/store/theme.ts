import { create } from "zustand"

export type Theme = "light" | "dark" | "system"

const STORAGE_KEY = "liquidnotes-theme"

const systemDark = () =>
  window.matchMedia("(prefers-color-scheme: dark)").matches

/** Toggle the `.dark` class that shadcn's tokens key off. */
function apply(theme: Theme) {
  const dark = theme === "dark" || (theme === "system" && systemDark())
  document.documentElement.classList.toggle("dark", dark)
}

interface ThemeStore {
  theme: Theme
  setTheme: (theme: Theme) => void
}

export const useTheme = create<ThemeStore>((set) => ({
  theme: (localStorage.getItem(STORAGE_KEY) as Theme | null) ?? "system",
  setTheme: (theme) => {
    localStorage.setItem(STORAGE_KEY, theme)
    apply(theme)
    set({ theme })
  },
}))

/** Apply the persisted choice on startup and follow the OS when in "system". */
export function initTheme() {
  apply(useTheme.getState().theme)
  window
    .matchMedia("(prefers-color-scheme: dark)")
    .addEventListener("change", () => {
      if (useTheme.getState().theme === "system") apply("system")
    })
}
