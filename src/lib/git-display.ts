import { SquareKanban, Calendar, FileText } from "lucide-react"

export interface ChangeDisplay {
  /** Human label for a changed path. */
  label: string
  icon: typeof FileText
  /** True for our internal documents (boards/events) presented as objects
   *  rather than files, so the UI can hide that they're JSON. */
  friendly: boolean
}

/**
 * Describe a git-changed path for display. The vault's internal documents are
 * shown as the thing they represent — "Boards", "Calendar events" — instead of
 * `.noteapp/*.json`. Notes keep their path.
 */
export function describeChange(path: string): ChangeDisplay {
  if (path.endsWith(".noteapp/boards.json")) {
    return { label: "Boards", icon: SquareKanban, friendly: true }
  }
  if (path.endsWith(".noteapp/events.json")) {
    return { label: "Calendar events", icon: Calendar, friendly: true }
  }
  return { label: path, icon: FileText, friendly: false }
}
