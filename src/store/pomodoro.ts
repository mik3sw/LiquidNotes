import { create } from "zustand"

export type Phase = "work" | "short" | "long"

export interface PomodoroConfig {
  workMin: number
  shortMin: number
  longMin: number
  /** Take a long break after this many completed work sessions. */
  longEvery: number
  /** Automatically start the next phase when one ends. */
  autoStart: boolean
}

const DEFAULTS: PomodoroConfig = {
  workMin: 25,
  shortMin: 5,
  longMin: 15,
  longEvery: 4,
  autoStart: true,
}
const STORAGE_KEY = "liquidnotes-pomodoro"

function loadConfig(): PomodoroConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? { ...DEFAULTS, ...JSON.parse(raw) } : DEFAULTS
  } catch {
    return DEFAULTS
  }
}

export function phaseSeconds(cfg: PomodoroConfig, phase: Phase): number {
  const min =
    phase === "work" ? cfg.workMin : phase === "short" ? cfg.shortMin : cfg.longMin
  return Math.max(1, Math.round(min * 60))
}

/** Seconds → `m:ss`. */
export function formatClock(total: number): string {
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${String(s).padStart(2, "0")}`
}

interface PomodoroState {
  config: PomodoroConfig
  phase: Phase
  running: boolean
  /** Seconds left in the current phase (kept current by the timer hook). */
  remaining: number
  /** Epoch ms when the current phase ends; null while paused. Source of truth
   *  for the countdown so it stays accurate despite timer throttling. */
  endsAt: number | null
  /** Work sessions finished since the app started. */
  completed: number
  /** Work sessions since the last long break (0..longEvery). */
  cycle: number

  start: () => void
  pause: () => void
  toggle: () => void
  reset: () => void
  /** Manually move to the next phase, paused. */
  skip: () => void
  /** Advance to the next phase when time is up; returns the new phase. */
  advance: () => Phase
  /** Recompute `remaining` from `endsAt` (called each timer tick). */
  syncRemaining: () => void
  setConfig: (patch: Partial<PomodoroConfig>) => void
  resetStats: () => void
}

/** Next phase after the current one completes (work → break → work …). */
function nextPhase(
  s: Pick<PomodoroState, "config" | "phase" | "completed" | "cycle">,
): Pick<PomodoroState, "phase" | "completed" | "cycle"> {
  if (s.phase === "work") {
    const cycle = s.cycle + 1
    const long = cycle >= s.config.longEvery
    return {
      phase: long ? "long" : "short",
      completed: s.completed + 1,
      cycle: long ? 0 : cycle,
    }
  }
  return { phase: "work", completed: s.completed, cycle: s.cycle }
}

const initial = loadConfig()

export const usePomodoro = create<PomodoroState>((set, get) => ({
  config: initial,
  phase: "work",
  running: false,
  remaining: phaseSeconds(initial, "work"),
  endsAt: null,
  completed: 0,
  cycle: 0,

  start: () =>
    set((s) => {
      const remaining = s.remaining > 0 ? s.remaining : phaseSeconds(s.config, s.phase)
      return { running: true, remaining, endsAt: Date.now() + remaining * 1000 }
    }),

  pause: () =>
    set((s) => ({
      running: false,
      endsAt: null,
      remaining: s.endsAt
        ? Math.max(0, Math.ceil((s.endsAt - Date.now()) / 1000))
        : s.remaining,
    })),

  toggle: () => (get().running ? get().pause() : get().start()),

  reset: () =>
    set((s) => ({
      running: false,
      endsAt: null,
      remaining: phaseSeconds(s.config, s.phase),
    })),

  skip: () => {
    const s = get()
    const np = nextPhase(s)
    set({
      ...np,
      remaining: phaseSeconds(s.config, np.phase),
      running: false,
      endsAt: null,
    })
  },

  advance: () => {
    const s = get()
    const np = nextPhase(s)
    const remaining = phaseSeconds(s.config, np.phase)
    const running = s.config.autoStart
    set({
      ...np,
      remaining,
      running,
      endsAt: running ? Date.now() + remaining * 1000 : null,
    })
    return np.phase
  },

  syncRemaining: () =>
    set((s) => {
      if (!s.running || s.endsAt == null) return {}
      return { remaining: Math.max(0, Math.ceil((s.endsAt - Date.now()) / 1000)) }
    }),

  setConfig: (patch) =>
    set((s) => {
      const config = { ...s.config, ...patch }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config))
      // When idle, reflect any duration change in the visible remaining.
      return {
        config,
        remaining: s.running ? s.remaining : phaseSeconds(config, s.phase),
      }
    }),

  resetStats: () => set({ completed: 0, cycle: 0 }),
}))
