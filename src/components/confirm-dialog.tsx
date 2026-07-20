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

/** Global confirmation dialog driven by `useUI().confirm()`. Destructive by
 *  default (red trash treatment); pass `destructive: false` for neutral asks. */
export function ConfirmDialog() {
  const state = useUI((s) => s.confirmState)
  const resolveConfirm = useUI((s) => s.resolveConfirm)

  const open = !!state?.open
  const destructive = state?.destructive ?? true

  return (
    <Dialog open={open} onOpenChange={(o) => !o && resolveConfirm(false)}>
      <DialogContent className="max-w-sm sm:max-w-sm">
        <DialogHeader>
          {destructive && (
            <div className="flex size-9 items-center justify-center rounded-full bg-destructive/10 text-destructive">
              <Trash2 className="size-5" />
            </div>
          )}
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
            variant={destructive ? "destructive" : "default"}
            autoFocus
            onClick={() => resolveConfirm(true)}
          >
            {state?.confirmText ?? (destructive ? "Delete" : "OK")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
