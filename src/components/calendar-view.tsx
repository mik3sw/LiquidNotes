import { useMemo, useState } from "react"
import { ChevronLeft, ChevronRight, Plus, Calendar } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { EventDialog } from "@/components/event-dialog"
import { cn } from "@/lib/utils"
import { dayKey, localDayStartISO, formatTime } from "@/lib/datetime"
import * as api from "@/lib/api"
import { useEvents } from "@/store/events"
import { useUI } from "@/store/ui"
import type { Event } from "@/lib/api"

/** Localized short weekday labels, Monday-first (reference week: 2024-01-01 = Mon). */
const WEEKDAYS = Array.from({ length: 7 }, (_, i) =>
  new Intl.DateTimeFormat(undefined, { weekday: "short" }).format(
    new Date(2024, 0, 1 + i),
  ),
)

export function CalendarView() {
  const data = useEvents((s) => s.data)
  const ask = useUI((s) => s.ask)
  const [cursor, setCursor] = useState(() => {
    const d = new Date()
    return new Date(d.getFullYear(), d.getMonth(), 1)
  })
  const [openEventId, setOpenEventId] = useState<string | null>(null)

  const openEvent = data.events.find((e) => e.id === openEventId) ?? null

  // Bucket events by their start day for O(1) per-cell lookup.
  const byDay = useMemo(() => {
    const map = new Map<string, Event[]>()
    for (const ev of data.events) {
      const d = new Date(ev.start)
      if (Number.isNaN(d.getTime())) continue
      const key = dayKey(d)
      ;(map.get(key) ?? map.set(key, []).get(key)!).push(ev)
    }
    for (const list of map.values()) {
      list.sort((a, b) => {
        if (a.all_day !== b.all_day) return a.all_day ? -1 : 1
        return a.start.localeCompare(b.start)
      })
    }
    return map
  }, [data.events])

  // 6-week grid (42 cells) starting on the Monday on/before the 1st.
  const cells = useMemo(() => {
    const firstWeekday = (cursor.getDay() + 6) % 7 // 0 = Monday
    const start = new Date(cursor)
    start.setDate(1 - firstWeekday)
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start)
      d.setDate(start.getDate() + i)
      return d
    })
  }, [cursor])

  const todayKey = dayKey(new Date())
  const monthLabel = new Intl.DateTimeFormat(undefined, {
    month: "long",
    year: "numeric",
  }).format(cursor)

  const shiftMonth = (delta: number) =>
    setCursor((c) => new Date(c.getFullYear(), c.getMonth() + delta, 1))
  const goToday = () => {
    const d = new Date()
    setCursor(new Date(d.getFullYear(), d.getMonth(), 1))
  }

  const addEvent = async (day: Date) => {
    const title = await ask({
      title: "New event",
      label: new Intl.DateTimeFormat(undefined, {
        weekday: "long",
        month: "long",
        day: "numeric",
      }).format(day),
      placeholder: "What's happening?",
      confirmText: "Create",
    })
    if (!title) return
    try {
      const created = await api.eventCreate(title, localDayStartISO(day), true)
      await useEvents.getState().load()
      setOpenEventId(created.id)
    } catch (e) {
      toast.error(String(e))
    }
  }

  return (
    <div className="flex h-full flex-col">
      {/* Toolbar */}
      <div className="flex items-center gap-2 px-4 py-3">
        <Calendar className="size-4 text-primary" />
        <span className="text-sm font-medium capitalize">{monthLabel}</span>
        <div className="ml-auto flex items-center gap-1">
          <Button variant="outline" size="sm" onClick={goToday}>
            Today
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => shiftMonth(-1)}
            title="Previous month"
          >
            <ChevronLeft className="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => shiftMonth(1)}
            title="Next month"
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </div>

      {/* Weekday header */}
      <div className="grid grid-cols-7 border-b px-4 text-xs font-medium text-muted-foreground">
        {WEEKDAYS.map((w) => (
          <div key={w} className="py-1.5 text-center capitalize">
            {w}
          </div>
        ))}
      </div>

      {/* Day grid */}
      <div className="grid min-h-0 flex-1 grid-cols-7 grid-rows-6 gap-px overflow-hidden px-4 pb-4">
        {cells.map((day) => {
          const key = dayKey(day)
          const inMonth = day.getMonth() === cursor.getMonth()
          const isToday = key === todayKey
          const events = byDay.get(key) ?? []
          return (
            <button
              key={key}
              onClick={() => addEvent(day)}
              className={cn(
                "group flex min-h-0 flex-col overflow-hidden rounded-lg border border-transparent p-1 text-left transition-colors hover:border-border hover:bg-accent/40",
                !inMonth && "opacity-40",
              )}
            >
              <div className="flex items-center justify-between px-1">
                <span
                  className={cn(
                    "flex size-6 items-center justify-center rounded-full text-xs",
                    isToday && "bg-primary font-medium text-primary-foreground",
                  )}
                >
                  {day.getDate()}
                </span>
                <Plus className="size-3 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
              </div>
              <div className="mt-0.5 flex min-h-0 flex-1 flex-col gap-0.5 overflow-hidden">
                {events.slice(0, 3).map((ev) => (
                  <span
                    key={ev.id}
                    role="button"
                    tabIndex={0}
                    onClick={(e) => {
                      e.stopPropagation()
                      setOpenEventId(ev.id)
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.stopPropagation()
                        setOpenEventId(ev.id)
                      }
                    }}
                    className="truncate rounded bg-primary/10 px-1 py-0.5 text-[11px] leading-tight text-foreground hover:bg-primary/20"
                    title={ev.title}
                  >
                    {!ev.all_day && (
                      <span className="mr-1 text-muted-foreground">
                        {formatTime(ev.start)}
                      </span>
                    )}
                    {ev.title || "Untitled"}
                  </span>
                ))}
                {events.length > 3 && (
                  <span className="px-1 text-[10px] text-muted-foreground">
                    +{events.length - 3} more
                  </span>
                )}
              </div>
            </button>
          )
        })}
      </div>

      <EventDialog event={openEvent} onClose={() => setOpenEventId(null)} />
    </div>
  )
}
