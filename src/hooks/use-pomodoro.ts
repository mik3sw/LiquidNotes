import { useEffect } from "react"
import { usePomodoro } from "@/store/pomodoro"
import { notify } from "@/lib/notify"

const TICK_MS = 500

/**
 * Drives the Pomodoro countdown at the app level (mounted once, like
 * useReminders) so the timer keeps running while the user works in other
 * sections. Ticks recompute `remaining` from the phase's end timestamp and
 * fire a notification when a phase completes.
 */
export function usePomodoroTimer() {
  useEffect(() => {
    const id = window.setInterval(() => {
      const s = usePomodoro.getState()
      if (!s.running || s.endsAt == null) return
      if (Date.now() >= s.endsAt) {
        const finished = s.phase
        const next = usePomodoro.getState().advance()
        notify(
          finished === "work" ? "Pomodoro complete 🍅" : "Break over",
          next === "work"
            ? "Back to work"
            : next === "long"
              ? "Time for a long break"
              : "Time for a short break",
        )
      } else {
        s.syncRemaining()
      }
    }, TICK_MS)
    return () => window.clearInterval(id)
  }, [])
}
