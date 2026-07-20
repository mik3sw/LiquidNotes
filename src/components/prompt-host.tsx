import { useEffect, useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useUI } from "@/store/ui"

/** Renders the single global prompt dialog driven by `useUI().ask()`. */
export function PromptHost() {
  const prompt = useUI((s) => s.prompt)
  const resolvePrompt = useUI((s) => s.resolvePrompt)
  const [value, setValue] = useState("")

  useEffect(() => {
    if (prompt?.open) setValue(prompt.defaultValue ?? "")
  }, [prompt])

  const open = !!prompt?.open

  const confirm = () => resolvePrompt(value.trim() ? value.trim() : null)

  return (
    <Dialog open={open} onOpenChange={(o) => !o && resolvePrompt(null)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{prompt?.title ?? ""}</DialogTitle>
          {prompt?.label ? (
            <DialogDescription>{prompt.label}</DialogDescription>
          ) : null}
        </DialogHeader>
        <Input
          autoFocus
          value={value}
          placeholder={prompt?.placeholder}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") confirm()
          }}
        />
        <DialogFooter>
          <Button variant="outline" onClick={() => resolvePrompt(null)}>
            Cancel
          </Button>
          <Button onClick={confirm}>{prompt?.confirmText ?? "OK"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
