import { FolderPlus, FolderOpen, Waves } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useVault } from "@/store/vault"

export function Welcome() {
  const pickAndCreateVault = useVault((s) => s.pickAndCreateVault)
  const pickAndOpenVault = useVault((s) => s.pickAndOpenVault)

  return (
    <div className="flex h-full items-center justify-center p-6">
      <div className="flex max-w-md flex-col items-center gap-6 text-center">
        <div className="flex size-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
          <Waves className="size-7" />
        </div>
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold">LiquidNotes</h1>
          <p className="text-sm text-muted-foreground">
            Plain-text, git-backed notes. A vault is just a folder — sync it with
            GitHub or any self-hosted git remote, branch it, diff it. No account
            required.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button onClick={pickAndCreateVault}>
            <FolderPlus data-icon="inline-start" />
            Create a vault
          </Button>
          <Button variant="outline" onClick={pickAndOpenVault}>
            <FolderOpen data-icon="inline-start" />
            Open existing
          </Button>
        </div>
      </div>
    </div>
  )
}
