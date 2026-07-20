import { Trash2 } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { useUI } from "@/store/ui"

/** Global destructive-confirmation dialog driven by `useUI().confirm()`. */
export function ConfirmDialog() {
  const state = useUI((s) => s.confirmState)
  const resolveConfirm = useUI((s) => s.resolveConfirm)

  const open = !!state?.open

  return (
    <Dialog open={open} onOpenChange={(o) => !o && resolveConfirm(false)}>
      <DialogContent className="max-w-sm sm:max-w-sm">
        <DialogHeader>
          <div className="flex size-9 items-center justify-center rounded-full bg-destructive/10 text-destructive">
            <Trash2 className="size-5" />
          </div>
          <DialogTitle>{state?.title ?? ""}</DialogTitle>
          {state?.description ? (
            <DialogDescription>{state.description}</DialogDescription>
          ) : null}
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => resolveConfirm(false)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            autoFocus
            onClick={() => resolveConfirm(true)}
          >
            {state?.confirmText ?? "Delete"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
