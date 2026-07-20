import { useEffect, useRef } from "react"
import { useBoards } from "@/store/boards"
import { useEvents } from "@/store/events"
import { notify, ensureNotificationPermission } from "@/lib/notify"
import { formatDateTime } from "@/lib/datetime"

const CHECK_INTERVAL_MS = 30_000

/**
 * Fires reminders for tasks and events whose reminder time has passed. Runs
 * while the app is open; reminders that came due while it was closed fire on the
 * next launch (catch-up), since the scan simply compares `remind_at` to now.
 * Each item is marked `reminded` once fired so it never repeats. Reminders are
 * surfaced via {@link notify} (always-visible toast + best-effort OS notification).
 */
export function useReminders() {
  const firing = useRef<Set<string>>(new Set())

  useEffect(() => {
    let cancelled = false

    const scan = async () => {
      const now = Date.now()

      const dueTasks = useBoards
        .getState()
        .data.tasks.filter(
          (t) =>
            t.remind_at != null &&
            !t.reminded &&
            !t.done &&
            !firing.current.has(t.id) &&
            new Date(t.remind_at).getTime() <= now,
        )
      for (const task of dueTasks) {
        if (cancelled) return
        firing.current.add(task.id)
        try {
          await notify(
            task.title || "Task reminder",
            task.due ? `Due ${formatDateTime(task.due)}` : "Reminder",
          )
          await useBoards.getState().updateTask(task.id, { reminded: true })
        } finally {
          firing.current.delete(task.id)
        }
      }

      const dueEvents = useEvents
        .getState()
        .data.events.filter(
          (e) =>
            e.remind_at != null &&
            !e.reminded &&
            !firing.current.has(e.id) &&
            new Date(e.remind_at).getTime() <= now,
        )
      for (const event of dueEvents) {
        if (cancelled) return
        firing.current.add(event.id)
        try {
          await notify(
            event.title || "Event reminder",
            event.all_day ? "All day" : `Starts ${formatDateTime(event.start)}`,
          )
          await useEvents.getState().updateEvent(event.id, { reminded: true })
        } finally {
          firing.current.delete(event.id)
        }
      }
    }

    // Ask for notification permission up front so the OS prompt appears early
    // rather than at the moment the first reminder happens to fire.
    ensureNotificationPermission()

    // Kick off shortly after mount (catch-up), then poll.
    const first = window.setTimeout(scan, 1500)
    const interval = window.setInterval(scan, CHECK_INTERVAL_MS)
    return () => {
      cancelled = true
      window.clearTimeout(first)
      window.clearInterval(interval)
    }
  }, [])
}
