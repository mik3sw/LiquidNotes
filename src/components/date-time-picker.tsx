import { useState } from "react"
import { format } from "date-fns"
import { Calendar as CalendarIcon, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

const HOURS = Array.from({ length: 24 }, (_, i) => i)
const MINUTES = Array.from({ length: 60 }, (_, i) => i)
const pad = (n: number) => String(n).padStart(2, "0")

/**
 * Date (+ optional time) picker built entirely from JS-rendered primitives
 * (react-day-picker calendar + Select dropdowns) — deliberately no native
 * `datetime-local`/`time` inputs, which are unreliable inside the Tauri
 * WKWebView. Emits an ISO/UTC string (or null when cleared) via `onChange`.
 */
export function DateTimePicker({
  value,
  onChange,
  withTime = true,
  placeholder = "Pick a date",
  clearable = true,
}: {
  value: string | null
  onChange: (iso: string | null) => void
  withTime?: boolean
  placeholder?: string
  clearable?: boolean
}) {
  const [open, setOpen] = useState(false)
  const parsed = value ? new Date(value) : undefined
  const date = parsed && !Number.isNaN(parsed.getTime()) ? parsed : undefined

  const emit = (d: Date | undefined) => onChange(d ? d.toISOString() : null)

  const pickDay = (day: Date | undefined) => {
    if (!day) {
      emit(undefined)
      return
    }
    const next = new Date(day)
    if (withTime && date) next.setHours(date.getHours(), date.getMinutes(), 0, 0)
    else next.setHours(0, 0, 0, 0)
    emit(next)
  }

  const setHour = (h: string) => {
    const next = new Date(date ?? new Date())
    next.setHours(Number(h), next.getMinutes(), 0, 0)
    emit(next)
  }
  const setMinute = (m: string) => {
    const next = new Date(date ?? new Date())
    next.setMinutes(Number(m), 0, 0)
    emit(next)
  }

  const label = date
    ? format(date, withTime ? "d MMM yyyy, HH:mm" : "d MMM yyyy")
    : placeholder

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="outline"
            data-empty={!date}
            className="w-full justify-start font-normal data-[empty=true]:text-muted-foreground"
          />
        }
      >
        <CalendarIcon data-icon="inline-start" />
        {label}
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar mode="single" selected={date} onSelect={pickDay} />
        {withTime && (
          <div className="flex items-center gap-2 border-t p-3">
            <span className="text-xs text-muted-foreground">Time</span>
            <Select
              value={date ? String(date.getHours()) : null}
              onValueChange={(h) => setHour(String(h))}
              disabled={!date}
            >
              <SelectTrigger size="sm" className="w-15">
                <SelectValue placeholder="HH" />
              </SelectTrigger>
              <SelectContent>
                {HOURS.map((h) => (
                  <SelectItem key={h} value={String(h)}>
                    {pad(h)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span className="text-muted-foreground">:</span>
            <Select
              value={date ? String(date.getMinutes()) : null}
              onValueChange={(m) => setMinute(String(m))}
              disabled={!date}
            >
              <SelectTrigger size="sm" className="w-15">
                <SelectValue placeholder="MM" />
              </SelectTrigger>
              <SelectContent>
                {MINUTES.map((m) => (
                  <SelectItem key={m} value={String(m)}>
                    {pad(m)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        {clearable && date && (
          <div className="flex justify-end border-t p-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                emit(undefined)
                setOpen(false)
              }}
            >
              <X data-icon="inline-start" />
              Clear
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}
