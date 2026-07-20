import { create } from "zustand"
import { toast } from "sonner"
import * as api from "@/lib/api"
import type { EventsData, EventPatch } from "@/lib/api"

const EMPTY: EventsData = { events: [] }

interface EventsStore {
  data: EventsData
  loaded: boolean

  load: () => Promise<void>
  reset: () => void

  createEvent: (title: string, start: string, allDay: boolean) => Promise<void>
  updateEvent: (id: string, patch: EventPatch) => Promise<void>
  deleteEvent: (id: string) => Promise<void>
}

export const useEvents = create<EventsStore>((set, get) => {
  /** Run a mutation, then reload the document from disk. */
  const run = async (fn: () => Promise<unknown>) => {
    try {
      await fn()
      await get().load()
    } catch (e) {
      toast.error(String(e))
    }
  }

  return {
    data: EMPTY,
    loaded: false,

    load: async () => {
      try {
        const data = await api.eventsLoad()
        set({ data, loaded: true })
      } catch (e) {
        toast.error(String(e))
      }
    },

    reset: () => set({ data: EMPTY, loaded: false }),

    createEvent: (title, start, allDay) =>
      run(() => api.eventCreate(title, start, allDay)),
    updateEvent: (id, patch) => run(() => api.eventUpdate(id, patch)),
    deleteEvent: (id) => run(() => api.eventDelete(id)),
  }
})
