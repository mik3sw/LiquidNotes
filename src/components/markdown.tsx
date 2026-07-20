import ReactMarkdown, {
  defaultUrlTransform,
  type Components,
} from "react-markdown"
import remarkGfm from "remark-gfm"
import { FileText, SquareKanban, SquareCheck, Calendar } from "lucide-react"
import { cn } from "@/lib/utils"
import { useUI, type MentionKind, type PreviewTarget } from "@/store/ui"

/** URL scheme per mention kind, e.g. `note:notes/work/idea.md`, `task:<id>`. */
export const MENTION_SCHEMES: Record<MentionKind, string> = {
  note: "note:",
  board: "board:",
  task: "task:",
  event: "event:",
}

const MENTION_ICON: Record<MentionKind, typeof FileText> = {
  note: FileText,
  board: SquareKanban,
  task: SquareCheck,
  event: Calendar,
}

/** Build the markdown link text for an `@`-mention of the given kind. */
export function mentionLink(kind: MentionKind, ref: string, label: string): string {
  return `[${label}](${MENTION_SCHEMES[kind]}${ref})`
}

/** Back-compat helper for note mentions. */
export function noteLink(path: string, label: string): string {
  return mentionLink("note", path, label)
}

/** Parse an href into a mention target, or null if it isn't one. */
function parseMention(href: string | undefined): PreviewTarget | null {
  if (!href) return null
  for (const kind of Object.keys(MENTION_SCHEMES) as MentionKind[]) {
    const scheme = MENTION_SCHEMES[kind]
    if (href.startsWith(scheme)) return { kind, ref: href.slice(scheme.length) }
  }
  return null
}

/**
 * Renders Markdown (GFM) read-only. Mention links (`note:`/`board:`/`task:`/
 * `event:`) become inline buttons that open a read-only preview dialog; every
 * other link opens externally.
 */
export function Markdown({
  children,
  className,
}: {
  children: string
  className?: string
}) {
  const openPreview = useUI((s) => s.openPreview)

  const components: Components = {
    a({ href, children }) {
      const target = parseMention(href)
      if (target) {
        const Icon = MENTION_ICON[target.kind]
        return (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              openPreview(target)
            }}
            className="inline-flex items-center gap-0.5 rounded bg-primary/10 px-1 py-0.5 align-baseline font-medium text-primary hover:bg-primary/20"
          >
            <Icon className="size-3" />
            {children}
          </button>
        )
      }
      return (
        <a href={href} target="_blank" rel="noreferrer noopener">
          {children}
        </a>
      )
    },
  }

  return (
    <div
      className={cn(
        "prose-sm max-w-none text-sm leading-relaxed [&_a]:text-primary [&_a]:underline [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5 [&_code]:text-xs [&_h1]:mt-3 [&_h1]:mb-1 [&_h1]:text-base [&_h1]:font-semibold [&_h2]:mt-3 [&_h2]:mb-1 [&_h2]:text-sm [&_h2]:font-semibold [&_li]:my-0.5 [&_p]:my-1.5 [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:bg-muted [&_pre]:p-2 [&_ul]:my-1.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-1.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_blockquote]:border-l-2 [&_blockquote]:border-border [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground",
        className,
      )}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={components}
        // Keep our custom mention schemes; react-markdown's default transform
        // would otherwise strip `note:`/`board:`/`task:`/`event:` URLs as unsafe.
        urlTransform={(url) => (parseMention(url) ? url : defaultUrlTransform(url))}
      >
        {children}
      </ReactMarkdown>
    </div>
  )
}
