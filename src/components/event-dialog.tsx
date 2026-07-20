import { useEffect, useRef, useState } from "react"
import { Trash2, Clock, Bell, MapPin } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Checkbox } from "@/components/ui/checkbox"
import { MentionTextarea } from "@/components/mention-textarea"
import { DateTimePicker } from "@/components/date-time-picker"
import { useEvents } from "@/store/events"
import type { Event } from "@/lib/api"

export function EventDialog({
  event,
  onClose,
}: {
  event: Event | null
  onClose: () => void
}) {
  const updateEvent = useEvents((s) => s.updateEvent)
  const deleteEvent = useEvents((s) => s.deleteEvent)

  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [location, setLocation] = useState("")
  const saved = useRef({ title: "", description: "", location: "" })

  // Seed local text fields when a different event opens (keyed on id so store
  // reloads of the same event don't clobber in-progress edits). Date/time
  // fields are committed directly through DateTimePicker, so they aren't
  // buffered here.
  useEffect(() => {
    if (event) {
      setTitle(event.title)
      setDescription(event.description)
      setLocation(event.location)
      saved.current = {
        title: event.title,
        description: event.description,
        location: event.location,
      }
    }
  }, [event?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!event) return null

  const flushTitle = () => {
    const t = title.trim()
    if (t && t !== saved.current.title) {
      saved.current.title = t
      updateEvent(event.id, { title: t })
    }
  }
  const flushDescription = () => {
    if (description !== saved.current.description) {
      saved.current.description = description
      updateEvent(event.id, { description })
    }
  }
  const flushLocation = () => {
    if (location !== saved.current.location) {
      saved.current.location = location
      updateEvent(event.id, { location })
    }
  }

  const close = () => {
    flushTitle()
    flushDescription()
    flushLocation()
    onClose()
  }

  return (
    <Dialog open={event !== null} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-w-lg sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="sr-only">Edit event</DialogTitle>
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={flushTitle}
            placeholder="Event title"
            className="border-0 px-0 text-base font-medium shadow-none focus-visible:ring-0"
          />
        </DialogHeader>

        <div className="flex flex-col gap-4">
          {/* All-day toggle */}
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={event.all_day}
              onCheckedChange={(v) =>
                updateEvent(event.id, { all_day: Boolean(v) })
              }
            />
            All day
          </label>

          {/* Start + end */}
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
              <span className="flex items-center gap-1">
                <Clock className="size-3.5" /> Starts
              </span>
              <DateTimePicker
                value={event.start}
                withTime={!event.all_day}
                clearable={false}
                placeholder="Pick a date"
                onChange={(iso) => iso && updateEvent(event.id, { start: iso })}
              />
            </div>
            <div className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
              <span className="flex items-center gap-1">
                <Clock className="size-3.5" /> Ends
              </span>
              <DateTimePicker
                value={event.end}
                withTime={!event.all_day}
                placeholder="Optional"
                onChange={(iso) => updateEvent(event.id, { end: iso })}
              />
            </div>
          </div>

          {/* Location */}
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            <span className="flex items-center gap-1">
              <MapPin className="size-3.5" /> Location
            </span>
            <Input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              onBlur={flushLocation}
              placeholder="Where?"
            />
          </label>

          {/* Description with @note mentions */}
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted-foreground">
              Description — type @ to link a note
            </label>
            <MentionTextarea
              value={description}
              onChange={setDescription}
              placeholder="Add details, or @mention a note…"
              rows={4}
            />
            <div className="flex justify-end">
              <Button variant="ghost" size="sm" onClick={flushDescription}>
                Save description
              </Button>
            </div>
          </div>

          {/* Reminder */}
          <div className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            <span className="flex items-center gap-1">
              <Bell className="size-3.5" /> Remind me
            </span>
            <DateTimePicker
              value={event.remind_at}
              placeholder="No reminder"
              onChange={(iso) => updateEvent(event.id, { remind_at: iso })}
            />
          </div>

          <div className="flex items-center justify-between border-t pt-3">
            <Button
              variant="ghost"
              size="sm"
              className="text-destructive hover:text-destructive"
              onClick={() => {
                deleteEvent(event.id)
                onClose()
              }}
            >
              <Trash2 data-icon="inline-start" />
              Delete event
            </Button>
            <Button variant="outline" size="sm" onClick={close}>
              Done
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
