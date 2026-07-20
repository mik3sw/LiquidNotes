import React, { useEffect } from "react"
import ReactDOM from "react-dom/client"
import "./index.css"
import { SettingsDialog } from "@/components/settings-dialog"
import { ThemeToggle } from "@/components/theme-toggle"
import { useUI } from "@/store/ui"
import { initTheme } from "@/store/theme"

initTheme()

function Harness() {
  useEffect(() => {
    useUI.setState({ settingsOpen: true })
  }, [])
  return (
    <div className="p-8">
      <div className="mb-4 flex items-center gap-2 rounded-md border p-2">
        <span className="text-sm text-muted-foreground">Top-bar theme switcher →</span>
        <ThemeToggle />
      </div>
      <SettingsDialog />
    </div>
  )
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Harness />
  </React.StrictMode>,
)
