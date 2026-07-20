import { Play, Pause, RotateCcw, SkipForward } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import { usePomodoro, phaseSeconds, formatClock, type Phase } from "@/store/pomodoro"

const PHASE_LABEL: Record<Phase, string> = {
  work: "Focus",
  short: "Short break",
  long: "Long break",
}

const R = 130
const CIRC = 2 * Math.PI * R

export function PomodoroView() {
  const config = usePomodoro((s) => s.config)
  const phase = usePomodoro((s) => s.phase)
  const running = usePomodoro((s) => s.running)
  const remaining = usePomodoro((s) => s.remaining)
  const cycle = usePomodoro((s) => s.cycle)
  const toggle = usePomodoro((s) => s.toggle)
  const reset = usePomodoro((s) => s.reset)
  const skip = usePomodoro((s) => s.skip)

  const total = phaseSeconds(config, phase)
  const progress = total > 0 ? Math.min(1, (total - remaining) / total) : 0

  return (
    <div className="flex h-full flex-col items-center justify-center gap-8 p-8">
      <Badge variant={phase === "work" ? "default" : "secondary"}>
        {PHASE_LABEL[phase]}
      </Badge>

      <div className="relative size-72">
        <svg viewBox="0 0 300 300" className="size-full -rotate-90">
          <circle
            cx="150"
            cy="150"
            r={R}
            fill="none"
            strokeWidth="12"
            className="stroke-muted"
          />
          <circle
            cx="150"
            cy="150"
            r={R}
            fill="none"
            strokeWidth="12"
            strokeLinecap="round"
            className={cn(
              "transition-[stroke-dashoffset] duration-500 ease-linear",
              phase === "work" ? "stroke-primary" : "stroke-muted-foreground",
            )}
            strokeDasharray={CIRC}
            strokeDashoffset={CIRC * (1 - progress)}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-mono text-6xl font-semibold tabular-nums">
            {formatClock(remaining)}
          </span>
          <span className="mt-1 text-sm text-muted-foreground">
            {running ? "In progress" : "Paused"}
          </span>
        </div>
      </div>

      {/* Cycle progress dots */}
      <div className="flex items-center gap-1.5">
        {Array.from({ length: Math.max(1, config.longEvery) }, (_, i) => (
          <span
            key={i}
            className={cn(
              "size-2 rounded-full",
              i < cycle ? "bg-primary" : "bg-muted",
            )}
          />
        ))}
      </div>

      {/* Controls */}
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" onClick={reset} title="Reset phase">
          <RotateCcw className="size-4" />
        </Button>
        <Button size="lg" className="w-32" onClick={toggle}>
          {running ? (
            <>
              <Pause data-icon="inline-start" />
              Pause
            </>
          ) : (
            <>
              <Play data-icon="inline-start" />
              Start
            </>
          )}
        </Button>
        <Button variant="ghost" size="icon" onClick={skip} title="Skip to next">
          <SkipForward className="size-4" />
        </Button>
      </div>
    </div>
  )
}
