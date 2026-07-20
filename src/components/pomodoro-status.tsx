import { Timer } from "lucide-react"
import {
  usePomodoro,
  phaseSeconds,
  formatClock,
  type Phase,
} from "@/store/pomodoro"
import { useUI } from "@/store/ui"

const PHASE_SHORT: Record<Phase, string> = {
  work: "Focus",
  short: "Break",
  long: "Long break",
}

/**
 * Compact running-timer indicator shown in the top bar while a Pomodoro is in
 * progress. The progress bar shifts hue from green to red as the phase elapses.
 * Clicking it jumps to the Pomodoro section. Renders nothing when idle.
 */
export function PomodoroStatus() {
  const running = usePomodoro((s) => s.running)
  const phase = usePomodoro((s) => s.phase)
  const remaining = usePomodoro((s) => s.remaining)
  const config = usePomodoro((s) => s.config)
  const setSection = useUI((s) => s.setSection)

  const total = phaseSeconds(config, phase)
  const active = running || remaining < total
  if (!active) return null

  const progress = total > 0 ? Math.min(1, (total - remaining) / total) : 0
  const hue = Math.round(142 * (1 - progress)) // 142 (green) → 0 (red)

  return (
    <button
      onClick={() => setSection("pomodoro")}
      title="Open Pomodoro"
      className="flex w-full max-w-xs items-center gap-2 rounded-md px-2 py-1 hover:bg-accent"
    >
      <Timer className="size-3.5 shrink-0 text-muted-foreground" />
      <span className="shrink-0 text-xs text-muted-foreground">
        {PHASE_SHORT[phase]}
      </span>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full transition-all duration-500 ease-linear"
          style={{
            width: `${progress * 100}%`,
            backgroundColor: `hsl(${hue} 70% 45%)`,
          }}
        />
      </div>
      <span className="shrink-0 font-mono text-xs tabular-nums">
        {formatClock(remaining)}
      </span>
    </button>
  )
}
